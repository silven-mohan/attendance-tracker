// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

const PROJECT_ID = 'attendance-rules-test'

function validSharePayload(ownerUid, overrides = {}) {
  return {
    schemaVersion: 1,
    ownerUid,
    createdAt: serverTimestamp(),
    year: {
      name: '2026 Sem 1',
      start: '2026-07-01',
      end: '2026-12-20',
      target: 75,
      subjects: [{ id: 's1', name: 'Math', color: '#ff6b6b' }],
      schedule: { 1: [{ id: 's1', hours: 1 }] },
      holidays: [{ date: '2026-08-15', name: 'Independence Day' }],
    },
    ...overrides,
  }
}

describe('Firestore security rules', () => {
  let testEnv

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    })
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
  })

  afterAll(async () => {
    await testEnv?.cleanup()
  })

  it('isolates users/{uid} documents to the owning authenticated user', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore()
    const bobDb = testEnv.authenticatedContext('bob').firestore()
    const anonDb = testEnv.unauthenticatedContext().firestore()

    await assertSucceeds(setDoc(doc(aliceDb, 'users', 'alice'), { years: [], activeId: null }))
    await assertSucceeds(getDoc(doc(aliceDb, 'users', 'alice')))

    await assertFails(getDoc(doc(bobDb, 'users', 'alice')))
    await assertFails(setDoc(doc(bobDb, 'users', 'alice'), { years: [] }))
    await assertFails(getDoc(doc(anonDb, 'users', 'alice')))
    await assertFails(setDoc(doc(anonDb, 'users', 'alice'), { years: [] }))
  })

  it('allows valid share creation and public get, while rejecting invalid payloads and updates', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore()
    const bobDb = testEnv.authenticatedContext('bob').firestore()
    const anonDb = testEnv.unauthenticatedContext().firestore()
    const shareId = 'AbCdEfGh1234567890'

    await assertSucceeds(setDoc(doc(aliceDb, 'shares', shareId), validSharePayload('alice')))
    await assertSucceeds(getDoc(doc(anonDb, 'shares', shareId)))
    await assertFails(getDoc(doc(anonDb, 'shares', 'too-short')))

    // Spoofed ownerUid, unsupported schemaVersion, or extra personal fields must fail
    await assertFails(setDoc(doc(bobDb, 'shares', 'BbCdEfGh1234567890'), validSharePayload('alice')))
    await assertFails(
      setDoc(doc(aliceDb, 'shares', 'CbCdEfGh1234567890'), validSharePayload('alice', { schemaVersion: 2 }))
    )
    await assertFails(
      setDoc(
        doc(aliceDb, 'shares', 'DbCdEfGh1234567890'),
        validSharePayload('alice', {
          year: { ...validSharePayload('alice').year, records: { '2026-07-01': {} } },
        })
      )
    )
    await assertFails(setDoc(doc(anonDb, 'shares', 'EbCdEfGh1234567890'), validSharePayload('alice')))

    // Share snapshots are immutable (no updates)
    await assertFails(updateDoc(doc(aliceDb, 'shares', shareId), { schemaVersion: 1 }))
  })

  it('restricts share listing and deletion to the share owner', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore()
    const bobDb = testEnv.authenticatedContext('bob').firestore()
    const anonDb = testEnv.unauthenticatedContext().firestore()
    const shareId = 'AbCdEfGh1234567890'

    await assertSucceeds(setDoc(doc(aliceDb, 'shares', shareId), validSharePayload('alice')))

    await assertSucceeds(getDocs(query(collection(aliceDb, 'shares'), where('ownerUid', '==', 'alice'))))
    await assertFails(getDocs(collection(aliceDb, 'shares')))
    await assertFails(getDocs(query(collection(bobDb, 'shares'), where('ownerUid', '==', 'alice'))))
    await assertFails(getDocs(query(collection(anonDb, 'shares'), where('ownerUid', '==', 'alice'))))

    await assertFails(deleteDoc(doc(bobDb, 'shares', shareId)))
    await assertFails(deleteDoc(doc(anonDb, 'shares', shareId)))
    await assertSucceeds(deleteDoc(doc(aliceDb, 'shares', shareId)))
  })
})
