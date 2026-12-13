// SPDX-License-Identifier: MIT

import { describe, it, expect, vi } from 'vitest'

vi.mock('./firebase', () => ({ auth: {}, db: {}, google: {} }))

import { deleteAccountCompletely } from './persistence'

describe('Phase 1 account deletion & share cleanup', () => {
  it('reauthenticates with Google before deleting shares, user doc, and auth user', async () => {
    const order = []
    const currentUser = {
      uid: 'u-123',
      email: 'student@uni.edu',
      providerData: [{ providerId: 'google.com' }],
    }

    await deleteAccountCompletely({
      currentUser,
      prepareDelete: async () => {
        order.push('prepareDelete')
      },
      deps: {
        reauthenticateWithPopup: vi.fn(async () => {
          order.push('reauthPopup')
        }),
        deleteUserShares: vi.fn(async (uid) => {
          order.push(`deleteShares:${uid}`)
        }),
        deleteUserData: vi.fn(async (uid) => {
          order.push(`deleteUserData:${uid}`)
        }),
        deleteUser: vi.fn(async () => {
          order.push('deleteUser')
        }),
      },
    })

    expect(order).toEqual(['reauthPopup', 'prepareDelete', 'deleteShares:u-123', 'deleteUserData:u-123', 'deleteUser'])
  })

  it('aborts before deleting shares or user data when reauthentication fails', async () => {
    const currentUser = {
      uid: 'u-456',
      email: 'student@uni.edu',
      providerData: [{ providerId: 'password' }],
    }
    const deleteUserShares = vi.fn()
    const deleteUserData = vi.fn()
    const deleteUser = vi.fn()

    await expect(
      deleteAccountCompletely({
        currentUser,
        password: 'wrong-password',
        deps: {
          reauthenticateWithCredential: vi.fn(async () => {
            const err = new Error('Wrong password')
            err.code = 'auth/wrong-password'
            throw err
          }),
          deleteUserShares,
          deleteUserData,
          deleteUser,
        },
      })
    ).rejects.toThrow(/Wrong password/)

    expect(deleteUserShares).not.toHaveBeenCalled()
    expect(deleteUserData).not.toHaveBeenCalled()
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('requires current password for password-provider accounts before touching data', async () => {
    const currentUser = {
      uid: 'u-789',
      email: 'student@uni.edu',
      providerData: [{ providerId: 'password' }],
    }
    const deleteUserShares = vi.fn()
    const deleteUserData = vi.fn()

    await expect(
      deleteAccountCompletely({
        currentUser,
        password: '',
        deps: { deleteUserShares, deleteUserData },
      })
    ).rejects.toMatchObject({ code: 'auth/missing-password' })

    expect(deleteUserShares).not.toHaveBeenCalled()
    expect(deleteUserData).not.toHaveBeenCalled()
  })
})
