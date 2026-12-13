// SPDX-License-Identifier: MIT

const REDIRECT_FALLBACK_CODES = new Set([
  'auth/unauthorized-continue-uri',
  'auth/invalid-continue-uri',
  'auth/missing-continue-uri',
])

const AUTH_ERROR_MESSAGES = {
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/missing-email': 'Please enter your email address first.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'No email/password account found for this address.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
  'auth/popup-closed-by-user': 'Google sign-in popup was closed before completing.',
  'auth/popup-blocked': 'Popup blocked by browser. Allow popups for this site and try again.',
  'auth/user-disabled': 'This account has been disabled.',
}

/** Build ActionCodeSettings returning the user to the current app origin when valid. */
export function getActionCodeSettings() {
  if (typeof window === 'undefined' || !/^https?:/.test(window.location.origin)) {
    return null
  }
  return { url: window.location.origin }
}

/**
 * Call a Firebase Auth email helper with optional redirect settings, falling back
 * cleanly if the current host (e.g. a preview URL) is not in Firebase Authorized Domains.
 */
export async function sendWithOptionalRedirect(sender) {
  const settings = getActionCodeSettings()
  if (!settings) return sender(null)
  try {
    return await sender(settings)
  } catch (err) {
    if (REDIRECT_FALLBACK_CODES.has(err?.code)) {
      return sender(null)
    }
    throw err
  }
}

/** Return true if a signed-in email/password account still needs email verification. */
export function requiresEmailVerification(user) {
  if (!user || user.emailVerified) return false
  const providers = (user.providerData || []).map((p) => p?.providerId).filter(Boolean)
  if (providers.includes('google.com')) return false
  return providers.includes('password') || (providers.length === 0 && Boolean(user.email))
}

/** Translate Firebase Auth error codes into concise user-friendly messages. */
export function formatAuthError(err, fallback = 'Something went wrong. Please try again.') {
  const code = err?.code
  if (code && AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code]
  }
  if (typeof code === 'string' && code.startsWith('auth/')) {
    return code.replace('auth/', '').replace(/-/g, ' ')
  }
  return err?.message || fallback
}
