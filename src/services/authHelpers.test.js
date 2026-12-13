// SPDX-License-Identifier: MIT

import { describe, it, expect, vi } from 'vitest'
import { formatAuthError, requiresEmailVerification, sendWithOptionalRedirect } from './authHelpers.js'

describe('authHelpers', () => {
  it('detects unverified email/password accounts without gating Google or verified users', () => {
    expect(requiresEmailVerification(null)).toBe(false)
    expect(
      requiresEmailVerification({
        email: 'a@uni.edu',
        emailVerified: true,
        providerData: [{ providerId: 'password' }],
      })
    ).toBe(false)
    expect(
      requiresEmailVerification({
        email: 'g@uni.edu',
        emailVerified: false,
        providerData: [{ providerId: 'google.com' }],
      })
    ).toBe(false)
    expect(
      requiresEmailVerification({
        email: 'p@uni.edu',
        emailVerified: false,
        providerData: [{ providerId: 'password' }],
      })
    ).toBe(true)
  })

  it('falls back without redirect settings when Firebase rejects unauthorized continue URI', async () => {
    const originalWindow = globalThis.window
    globalThis.window = { location: { origin: 'https://preview.vercel.app' } }
    try {
      const sender = vi.fn(async (settings) => {
        if (settings) {
          const err = new Error('Unauthorized continue uri')
          err.code = 'auth/unauthorized-continue-uri'
          throw err
        }
        return 'ok'
      })

      await expect(sendWithOptionalRedirect(sender)).resolves.toBe('ok')
      expect(sender).toHaveBeenCalledTimes(2)
      expect(sender).toHaveBeenNthCalledWith(1, { url: 'https://preview.vercel.app' })
      expect(sender).toHaveBeenNthCalledWith(2, null)
    } finally {
      globalThis.window = originalWindow
    }
  })

  it('formats Firebase Auth errors cleanly', () => {
    expect(formatAuthError({ code: 'auth/too-many-requests' })).toMatch(/Too many attempts/i)
    expect(formatAuthError({ code: 'auth/invalid-credential' })).toMatch(/Incorrect email or password/i)
    expect(formatAuthError({ code: 'auth/custom-failure' })).toBe('custom failure')
  })
})
