// SPDX-License-Identifier: MIT

import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth'
import { auth, google } from '../services/firebase'
import { InAppBrowserWarning } from './InAppBrowserWarning'

export function AuthForm({ mode, setMode, pendingShareId }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const rememberShare = () => {
    if (!pendingShareId) return
    try {
      sessionStorage.setItem('att-pending-share', pendingShareId)
    } catch {}
  }

  const run = (fn) => {
    setErr('')
    setInfo('')
    rememberShare()
    fn().catch((e) => setErr(e.code?.replace('auth/', '').replace(/-/g, ' ') || 'Something went wrong'))
  }

  const handleReset = () => {
    setErr('')
    setInfo('')
    if (!email.trim()) {
      setErr('Enter your email above first, then tap Forgot password.')
      return
    }
    sendPasswordResetEmail(auth, email.trim())
      .then(() => setInfo('Password reset email sent. Check your inbox.'))
      .catch((e) => setErr(e.code?.replace('auth/', '').replace(/-/g, ' ') || 'Could not send reset email.'))
  }

  return (
    <>
      <InAppBrowserWarning />
      <button type="button" className="big" onClick={() => run(() => signInWithPopup(auth, google))}>
        Continue with Google
      </button>
      <div className="divider">
        <span>or with email</span>
      </div>

      <form
        className="auth-email-form"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email, pw))
        }}
      >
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
          <input
            id="auth-password"
            name="password"
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            placeholder="••••••••"
          />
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

        <button type="submit" className="big alt full-btn">
          {mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <div className="auth-secondary-links">
        {mode === 'in' && (
          <button type="button" className="auth-link-btn" onClick={handleReset}>
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="auth-link-btn"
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
