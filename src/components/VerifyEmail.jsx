// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useState } from 'react'
import { sendEmailVerification } from 'firebase/auth'
import { auth } from '../services/firebase'
import { formatAuthError, sendWithOptionalRedirect } from '../services/authHelpers'

export default function VerifyEmail({ user, onRefresh, onSignOut, onStartDemo }) {
  const [checking, setChecking] = useState(false)
  const [resending, setResending] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState(
    user?.email
      ? `We sent a verification link to ${user.email}. Click it, then return here or tap "I've verified my email".`
      : 'Check your inbox for a verification link before opening your workspace.'
  )

  const checkVerification = useCallback(
    async (silent = false) => {
      if (!silent) {
        setErr('')
        setChecking(true)
      }
      try {
        const verified = await onRefresh()
        if (!verified && !silent) {
          setErr('Email is not verified yet. Open the link in your inbox or spam folder and try again.')
        }
      } catch (e) {
        if (!silent) {
          setErr(formatAuthError(e, 'Could not refresh your account status.'))
        }
      } finally {
        if (!silent) setChecking(false)
      }
    },
    [onRefresh]
  )

  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState === 'hidden') return
      void checkVerification(true)
    }
    window.addEventListener('focus', onResume)
    document.addEventListener('visibilitychange', onResume)
    return () => {
      window.removeEventListener('focus', onResume)
      document.removeEventListener('visibilitychange', onResume)
    }
  }, [checkVerification])

  const handleResend = async () => {
    setErr('')
    setInfo('')
    setResending(true)
    try {
      const current = auth.currentUser || user
      if (!current) throw new Error('No active session found.')
      auth.useDeviceLanguage?.()
      await sendWithOptionalRedirect((settings) =>
        settings ? sendEmailVerification(current, settings) : sendEmailVerification(current)
      )
      setInfo(`Verification email sent to ${current.email}. Check your inbox and spam/junk folder.`)
    } catch (e) {
      setErr(formatAuthError(e, 'Could not resend verification email.'))
    } finally {
      setResending(false)
    }
  }

  return (
    <main className="login-wrap page-enter">
      <div className="login-grid" style={{ maxWidth: 520, gridTemplateColumns: '1fr' }}>
        <section className="login card" aria-labelledby="verify-email-title">
          <div className="login-head">
            <span className="pill-tag">Email Verification Required</span>
            <h1 id="verify-email-title">Verify your email to continue</h1>
            <p className="mut">
              Confirming <strong>{user?.email || 'your email address'}</strong> protects your attendance records and
              enables password recovery.
            </p>
          </div>

          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}
          {info && (
            <p className="ok-note" role="status" style={{ marginTop: 0 }}>
              {info}
            </p>
          )}

          <button
            type="button"
            className="big full-btn"
            disabled={checking}
            onClick={() => void checkVerification(false)}
          >
            {checking ? 'Checking status…' : "I've verified my email"}
          </button>

          <button type="button" className="ghost full-btn" disabled={resending} onClick={handleResend}>
            {resending ? 'Sending link…' : 'Resend verification email'}
          </button>

          <div className="auth-secondary-links">
            <button type="button" className="auth-link-btn" onClick={() => void onSignOut()}>
              Use a different account (Sign out)
            </button>
            {onStartDemo && (
              <button type="button" className="auth-link-btn" onClick={onStartDemo}>
                Explore sample workspace →
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
