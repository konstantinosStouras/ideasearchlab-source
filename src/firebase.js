import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

const firebaseConfig = {
  apiKey: "AIzaSyAPaJwdXmJhn8WVQDxwFZx5N5kX2loL5zY",
  authDomain: "ideasearchlab.firebaseapp.com",
  projectId: "ideasearchlab",
  storageBucket: "ideasearchlab.firebasestorage.app",
  messagingSenderId: "368057681732",
  appId: "1:368057681732:web:35d8aba8d387abc364f911",
}

// A platform launch must never reuse another student's or the instructor's
// login from this browser. The named app keeps this participant/session's
// Auth state separate while using the simulation's existing backend.
const handoff = typeof window.simpReadHandoff === 'function' ? window.simpReadHandoff('ideasearchlab') : null
const identity = handoff?.profile ? [handoff.profile.email, handoff.profile.studentId, handoff.session]
  .map(value => String(value || '').trim().toLowerCase()) : null
const app = identity ? initializeApp(firebaseConfig, 'simp-student:' + encodeURIComponent(JSON.stringify(identity)))
  : initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const functions = getFunctions(app, 'europe-west1')
