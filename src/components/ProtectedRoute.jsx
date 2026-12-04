import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { auth } from '../firebase'
import { prepareStudentAccount } from '../utils/simplatform'
import { isPreview } from '../utils/preview'

const ADMIN_EMAIL = 'admin@admin.com'

function Centered({ children }) {
  return <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', color:'var(--muted)' }}>{children}</div>
}

// Blocks unauthenticated users
export function RequireAuth({ children }) {
  const { user } = useAuth()
  if (user === undefined) return <Centered>Loading...</Centered>
  if (user === null) return <Navigate to="/login" replace />
  return children
}

// Participant routes: NO account screen. A visitor without a session gets a
// silent throwaway login minted for them (see provisionStudentAccount) —
// /login remains for instructors, and as the fallback if provisioning fails.
export function RequireStudent({ children }) {
  const { user } = useAuth()
  const [failed, setFailed] = useState(false)
  const [readyUid, setReadyUid] = useState(null)
  const started = useRef(false)
  useEffect(() => {
    if (user !== undefined && !started.current && !isPreview()) {
      started.current = true
      prepareStudentAccount(auth).then(student => setReadyUid(student.uid)).catch(err => {
        console.error('Silent sign-in failed:', err)
        setFailed(String(err?.message || '').includes('Platform launch expired') ? 'launch' : 'account')
      })
    }
  }, [user])
  useEffect(() => { const ready = e => { if(e.detail?.uid === auth.currentUser?.uid) setReadyUid(e.detail.uid) }; window.addEventListener('simp-participant-ready',ready); return () => window.removeEventListener('simp-participant-ready',ready) }, [])
  if (failed) return <Centered><div><p>Your saved session could not be opened. Return to the Simulation Platform and launch again.</p><button onClick={() => location.reload()}>Try again</button></div></Centered>
  if (isPreview()) return children
  if (!failed && (user === undefined || !user || readyUid !== user.uid)) return <Centered>Preparing your session...</Centered>
  if (user === null) return <Navigate to="/login" replace />
  return children
}

// Blocks authenticated users from seeing login page
export function RequireGuest({ children }) {
  const { user } = useAuth()
  if (user === undefined) return null
  if (user !== null) {
    if (user.email === ADMIN_EMAIL) return <Navigate to="/admin" replace />
    return <Navigate to="/join" replace />
  }
  return children
}

// Only allows admin@admin.com
export function RequireInstructor({ children }) {
  const { user } = useAuth()
  if (user === undefined) return null
  if (user === null) return <Navigate to="/login" replace />
  if (user.email !== ADMIN_EMAIL) return <Navigate to="/join" replace />
  return children
}
