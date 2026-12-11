import { useEffect, useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { RECOVERY_EVENT, recoveryFlag, type AppId } from './supabase'

const overlay: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 10000,
  background: 'rgba(15,23,42,0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
}
const card: CSSProperties = { background: '#fff', borderRadius: 16, padding: 24, width: '100%', maxWidth: 400, boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }
const input: CSSProperties = { width: '100%', boxSizing: 'border-box', height: 42, borderRadius: 8, border: '1px solid #d1d5db', padding: '0 12px', fontSize: 14, marginTop: 6 }
const button: CSSProperties = { width: '100%', height: 42, borderRadius: 8, border: 0, background: '#111827', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', marginTop: 16 }

/**
 * Shown after someone opens a "reset password" email link: lets them choose a new password.
 * Mount it once near the root of each app.
 */
export function PasswordRecoveryGate({ client, app }: { client: SupabaseClient; app: AppId }) {
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(recoveryFlag(app)) === '1'
    } catch {
      return false
    }
  })
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<AppId>).detail === app) setOpen(true)
    }
    window.addEventListener(RECOVERY_EVENT, on)
    return () => window.removeEventListener(RECOVERY_EVENT, on)
  }, [app])

  const close = () => {
    try {
      sessionStorage.removeItem(recoveryFlag(app))
    } catch {
      /* nothing stored */
    }
    setOpen(false)
  }

  const save = async () => {
    if (pw.length < 8) return setError('Use at least 8 characters.')
    if (pw !== confirm) return setError('The passwords do not match.')
    setBusy(true)
    const { error: err } = await client.auth.updateUser({ password: pw })
    setBusy(false)
    if (err) return setError(err.message)
    setError('')
    setDone(true)
  }

  if (!open) return null
  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-labelledby="epne-recovery-title">
      <div style={card}>
        <h2 id="epne-recovery-title" style={{ margin: 0, fontSize: 20, color: '#111827' }}>
          {done ? 'Password updated' : 'Choose a new password'}
        </h2>
        {done ? (
          <>
            <p style={{ fontSize: 14, color: '#4b5563' }}>Your new password is saved. You are signed in.</p>
            <button style={button} onClick={close}>
              Continue
            </button>
          </>
        ) : (
          <>
            <label style={{ display: 'block', marginTop: 16, fontSize: 13, fontWeight: 600, color: '#374151' }}>
              New password
              <input style={input} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </label>
            <label style={{ display: 'block', marginTop: 12, fontSize: 13, fontWeight: 600, color: '#374151' }}>
              Confirm new password
              <input style={input} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            {error && (
              <p role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 10 }}>
                {error}
              </p>
            )}
            <button style={{ ...button, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => void save()}>
              {busy ? 'Saving…' : 'Save new password'}
            </button>
            <button style={{ ...button, background: 'transparent', color: '#4b5563', marginTop: 8 }} onClick={close}>
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** Clear message shown instead of a blank page when the app's .env is missing. */
export function ConfigErrorScreen({ title, message }: { title: string; message: string }) {
  return (
    <div style={{ ...overlay, position: 'static', minHeight: '100vh', background: '#f3f4f6' }}>
      <div role="alert" style={{ ...card, border: '1px solid #fecaca' }}>
        <h1 style={{ margin: 0, fontSize: 18, color: '#dc2626' }}>{title}</h1>
        <p style={{ fontSize: 14, color: '#111827', lineHeight: 1.6 }}>{message}</p>
      </div>
    </div>
  )
}
