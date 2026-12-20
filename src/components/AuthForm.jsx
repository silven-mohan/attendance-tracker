// SPDX-License-Identifier: MIT

import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth'
import { auth, google } from '../services/firebase'
import { formatAuthError, sendWithOptionalRedirect } from '../services/authHelpers'
import { InAppBrowserWarning } from './InAppBrowserWarning'

export function AuthForm({ mode, setMode, pendingShareId }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  const rememberShare = () => {
    const token =
      pendingShareId ||
      (typeof window !== 'undefined' && window.location.hash?.startsWith('#share=') ? window.location.hash : '')
    if (!token) return
    try {
      sessionStorage.setItem('att-pending-share', token)
    } catch {}
  }

  const run = async (fn, fallback) => {
    setErr('')
    setInfo('')
    rememberShare()
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setErr(formatAuthError(e, fallback))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setErr('Please enter your email address.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErr('Please enter a valid email address.')
      return
    }
    if (!pw) {
      setErr('Please enter your password.')
      return
    }
    if (mode === 'up' && pw.length < 6) {
      setErr('Password must be at least 6 characters.')
      return
    }
    void run(async () => {
      auth.useDeviceLanguage?.()
      if (mode === 'in') {
        await signInWithEmailAndPassword(auth, cleanEmail, pw)
        return
      }
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pw)
      try {
        await sendWithOptionalRedirect((settings) =>
          settings ? sendEmailVerification(cred.user, settings) : sendEmailVerification(cred.user)
        )
      } catch {
        // User lands on VerifyEmail screen immediately and can tap Resend if initial send hits rate limits
      }
    })
  }

  const handleReset = () => {
    setErr('')
    setInfo('')
    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setErr('Enter your email above first, then tap Forgot password.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErr('Please enter a valid email address.')
      return
    }
    void run(async () => {
      auth.useDeviceLanguage?.()
      await sendWithOptionalRedirect((settings) =>
        settings ? sendPasswordResetEmail(auth, cleanEmail, settings) : sendPasswordResetEmail(auth, cleanEmail)
      )
      setInfo(
        `If an email/password account exists for ${cleanEmail}, a password reset link has been sent. Check your inbox and spam/junk folder.`
      )
    }, 'Could not send reset email.')
  }

  return (
    <>
      <InAppBrowserWarning />
      <button
        type="button"
        className="big"
        disabled={busy}
        onClick={() => void run(() => signInWithPopup(auth, google))}
      >
        Continue with Google
      </button>
      <div className="divider">
        <span>or with email</span>
      </div>

      <form className="auth-email-form" noValidate onSubmit={handleSubmit}>
        <label htmlFor="auth-email">
          Email
          <input
            id="auth-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="you@university.edu"
          />
        </label>
        <label htmlFor="auth-password">
          Password
          <div className="pw-field">
            <input
              id="auth-password"
              name="password"
              type={showPw ? 'text' : 'password'}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              placeholder={showPw ? 'Enter password' : '••••••••'}
            />
            <button
              type="button"
              className="ghost pw-toggle"
              aria-pressed={showPw}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              onClick={() => setShowPw((v) => !v)}
            >
              {showPw ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        {info && (
          <p className="ok-note" role="status">
            {info}
          </p>
        )}

        <button type="submit" className="big alt full-btn" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <div className="auth-secondary-links">
        {mode === 'in' && (
          <button type="button" className="auth-link-btn" disabled={busy} onClick={handleReset}>
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="auth-link-btn"
          disabled={busy}
          onClick={() => {
            setErr('')
            setInfo('')
            setMode(mode === 'in' ? 'up' : 'in')
          }}
        >
          {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </div>
    </>
  )
}
