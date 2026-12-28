import { useEffect, useRef, useState } from 'react'
import API from './api'
import { AuthCtx } from './auth.jsx'

// The gateway authenticates the person. Only the worker knows their Habits profile.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [reason, setReason] = useState(null)
  const [status, setStatus] = useState('checking')
  const cover = useRef(null)
  const retry = useRef(null)

  useEffect(() => {
    let epoch = 0
    let ended = false
    function end() {
      ended = true
      epoch++
      setUser(null)
      setStatus('ended')
    }
    // Keep drafts mounted, but cover even dialogs rendered outside the root.
    function hide() {
      if (ended) return
      epoch++
      setStatus('checking')
      if (!cover.current.open) cover.current.showModal()
    }
    async function check() {
      if (ended || document.hidden) return
      const visit = ++epoch
      setStatus('checking')
      try {
        const me = await API.me()
        if (visit !== epoch || document.hidden) return
        setUser(me.authenticated ? me.user : null)
        setReason(me.authenticated ? null : (me.reason || 'unauthenticated'))
        setStatus('ready')
        cover.current.close()
      } catch {
        if (visit === epoch) setStatus('offline')
      }
    }
    const visibility = () => document.hidden ? hide() : check()
    const restore = event => { if (event.persisted) visibility() }
    retry.current = check
    window.addEventListener('habits-profile-ended', end)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', visibility)
    hide()
    check()
    return () => {
      epoch++
      window.removeEventListener('habits-profile-ended', end)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  const refreshAuth = async () => {
    const me = await API.me()
    setUser(me.user || null)
    return me
  }

  if (status === 'ended') return (
    <main style={{ padding: 24 }}>
      <h2>Your session changed</h2>
      <p>Reopen Habits to check your profile. Previous edits won’t be sent again.</p>
      <button onClick={() => window.location.reload()}>Reopen Habits</button>
    </main>
  )

  return (
    <AuthCtx.Provider value={{ user, loaded: Boolean(user) || status === 'ready', reason, setUser, refreshAuth }}>
      <dialog ref={cover} onCancel={event => event.preventDefault()} aria-label="Habits profile"
        style={{ width: '100%', height: '100%', maxWidth: '100%', maxHeight: '100%', border: 0, boxSizing: 'border-box', padding: 24 }}>
        {status === 'offline' ? (
          <>
            <p>Couldn’t verify your Habits profile.</p>
            <button onClick={() => retry.current()}>Try again</button>
          </>
        ) : <p role="status">Checking your Habits profile…</p>}
      </dialog>
      {(user || status === 'ready') && children}
    </AuthCtx.Provider>
  )
}
