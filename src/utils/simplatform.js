// Simulation Platform integration (stouras.com/simulation).
//
// Students launched from the platform (and walk-ins alike) never see an
// account screen: RequireStudent (ProtectedRoute.jsx) calls
// provisionStudentAccount() to mint a SILENT, THROWAWAY login, and
// Registration auto-submits from the platform handoff (owner decision
// 2026-08: "each user plays once by entering a code").
//
// Why a throwaway email/password account and NOT Firebase anonymous auth:
// the deployed joinSession Cloud Function writes { name, email } from the
// auth token, and the Admin SDK rejects `undefined` values — an anonymous
// user (no email claim) would crash it server-side. Email/Password is the
// provider the app has always used, so a synthetic address + random password
// (never shown to anyone) keeps the deployed backend untouched. The
// student's REAL name rides as displayName and the real e-mail is recorded
// in the registration data.
import { createUserWithEmailAndPassword, updateProfile, signOut, setPersistence, browserSessionPersistence, signInWithCustomToken } from 'firebase/auth'
import { COUNTRIES } from '../data/formDefaults'
import { isPreview } from './preview'

const HANDOFF_KEY = 'simp:handoff:v1'
const MAX_AGE_MS = 6 * 60 * 60 * 1000   // a handoff older than 6 h is stale

// The launch handoff written by stouras.com/simulation (same origin), or null.
// A TEST ROUND ignores it: the sandbox rehearses the standalone flow (with its
// own random test data), so a real platform launch still sitting in this
// browser's localStorage must not silently answer the sandbox's forms.
export function platformHandoff() {
  if (isPreview()) return null
  if (typeof window.simpReadHandoff === 'function') return window.simpReadHandoff('ideasearchlab')
  try {
    const h = JSON.parse(localStorage.getItem(HANDOFF_KEY) || 'null')
    if (!h || h.sim !== 'ideasearchlab' || !h.profile) return null
    if (h.v === 2 || new URLSearchParams(location.search).has('simpLaunch')) return null
    if (!Number.isFinite(h.ts) || h.ts > Date.now() + 60000 || Date.now() - h.ts > MAX_AGE_MS) return null
    return h
  } catch {
    return null
  }
}

function randomId(len) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join('')
}

export async function provisionStudentAccount(auth) {
  const h = platformHandoff()
  const name = (h && h.profile.name) || 'Student'
  // Synthetic, never-mailed address; unique per play. Visible only in the
  // Firebase console's user list.
  const email = `student-${randomId(16)}@simplatform.stouras.com`
  const password = randomId(24)
  const cred = await createUserWithEmailAndPassword(auth, email, password)
  await updateProfile(cred.user, { displayName: name })
  // Refresh the ID token so callables (joinSession) see the name claim.
  await cred.user.getIdToken(true)
  return cred.user
}

let preparingStudent = null
// A shared computer can already be signed in as the previous participant.
// Bind a simulation login to the registration identity before rendering any
// participant route, and keep it in this tab so another tab cannot replace it.
export function prepareStudentAccount(auth, requestedCode) {
  if (preparingStudent) return preparingStudent
  preparingStudent = (async () => {
    const h = platformHandoff()
    if (new URLSearchParams(location.search).has('simpLaunch') && !h) throw new Error('Platform launch expired; return to the Simulation Platform and launch again.')
    if(h&&(h.session||requestedCode)){
      if(!window.SimpResume)throw Error('The platform resume service did not load. Reload this page.');
      const restored=await window.SimpResume.token({simulation:'ideasearchlab',project:'ideasearchlab',session:h.session||requestedCode});
      const student=(await signInWithCustomToken(auth,restored.customToken)).user;
      window.dispatchEvent(new CustomEvent('simp-participant-ready',{detail:{uid:student.uid}}));
      return student;
    }
    if (auth.app?.name?.startsWith('simp-student:')) return auth.currentUser || provisionStudentAccount(auth)
    if (!h) return auth.currentUser || provisionStudentAccount(auth)
    const identity = JSON.stringify([h.profile.email, h.profile.studentId]
      .map(value => String(value || '').trim().toLowerCase()))
    const bindingKey = 'simp:ideasearchlab:auth-identity:v1'
    await setPersistence(auth, browserSessionPersistence)
    let binding = null
    try { binding = JSON.parse(sessionStorage.getItem(bindingKey) || 'null') } catch {}
    if (auth.currentUser && binding?.uid === auth.currentUser.uid && binding.identity === identity) return auth.currentUser
    if (auth.currentUser) await signOut(auth)
    const user = await provisionStudentAccount(auth)
    sessionStorage.setItem(bindingKey, JSON.stringify({ uid: user.uid, identity }))
    return user
  })().finally(() => { preparingStudent = null })
  return preparingStudent
}

// Map the session's registration fields onto the platform profile: by the
// app's default field ids first, then by label text for admin-added fields.
const ID_MAP = {
  ucdStudentId: 'studentId',
  age: 'age',
  gender: 'gender',
  nationality: 'nationality',
  country: 'country',
  levelOfStudy: 'levelOfStudy',
  workExperience: 'workExperience',
  occupation: 'occupation',
  industry: 'industry',
  englishFluency: 'englishFluency',
}
const LABEL_MAP = [
  [/student\s*id|participant\s*id/i, 'studentId'],
  [/e-?mail/i, 'email'],
  [/full\s*name|^your\s+name/i, 'name'],
  [/^age\b/i, 'age'],
  [/^gender/i, 'gender'],
  [/nationality/i, 'nationality'],
  [/country/i, 'country'],
  [/level\s+of\s+study/i, 'levelOfStudy'],
  [/work\s+experience/i, 'workExperience'],
  [/occupation/i, 'occupation'],
  [/industr/i, 'industry'],
  [/english/i, 'englishFluency'],
]

export function registrationAnswers(fields, profile) {
  const out = {}
  fields.forEach(f => {
    let key = ID_MAP[f.id]
    if (!key) {
      const hit = LABEL_MAP.find(([re]) => re.test(f.label || ''))
      key = hit && hit[1]
    }
    const v = key ? profile[key] : undefined
    if (v == null || String(v).trim() === '') return
    const s = String(v).trim()
    // The answer must survive the Registration form's own validation, or the
    // field is left unanswered so the (pre-filled) form shows instead — the
    // same contract as portfoliofit's/answerarena's silent intakes. This is
    // what stops a custom session form (admin-edited options) or an
    // out-of-range number from being silently submitted off-list.
    if (f.type === 'number') {
      const n = Number(s)
      if (isNaN(n) || !Number.isInteger(n)) return
      if (f.min != null && n < f.min) return
      if (f.max != null && n > f.max) return
    }
    if (f.type === 'select' && Array.isArray(f.options) && f.options.length && !f.options.includes(s)) return
    if (f.type === 'country' && !COUNTRIES.includes(s)) return
    out[f.id] = s
  })
  return out
}
