// SPDX-License-Identifier: MIT

import { describe, it, expect, vi } from 'vitest'
import { generateKeyPairSync } from 'node:crypto'
import { generateVAPIDKeys } from 'web-push'
import {
  evaluateUserPushNotifications,
  fromFirestoreValue,
  runNotificationJob,
  toFirestoreValue,
} from './send-notifications.mjs'

function makeBaseUser(overrides = {}) {
  return {
    activeId: 'y1',
    prefs: {
      season: 'auto',
      tone: 'auto',
      pushEnabled: true,
      timezone: 'UTC',
      pushSubscriptions: [
        { endpoint: 'https://push.example.test/sub-1', keys: { p256dh: 'pk1', auth: 'ak1' }, updatedAt: 1000 },
      ],
      shownEvents: {},
      reported: {},
      notifications: [],
    },
    years: [
      {
        id: 'y1',
        name: '2026 Sem 1',
        start: '2026-07-01',
        end: '2026-09-30',
        target: 75,
        subjects: [
          { id: 's1', name: 'Physics', color: '#ff6b6b', minPct: 75 },
          { id: 's2', name: 'Math', color: '#4dabf7', minPct: 75 },
        ],
        schedule: {
          1: [
            { id: 's1', hours: 1 },
            { id: 's2', hours: 1 },
          ],
          2: [
            { id: 's1', hours: 1 },
            { id: 's2', hours: 1 },
          ],
          3: [
            { id: 's1', hours: 1 },
            { id: 's2', hours: 1 },
          ],
          4: [
            { id: 's1', hours: 1 },
            { id: 's2', hours: 1 },
          ],
          5: [
            { id: 's1', hours: 1 },
            { id: 's2', hours: 1 },
          ],
        },
        holidays: [],
        records: {
          '2026-07-01': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 0, s2: 1 }, condSnapshot: true },
        },
      },
    ],
    ...overrides,
  }
}

describe('Scheduled notification runner', () => {
  it('round-trips Firestore REST values cleanly', () => {
    const sample = {
      activeId: 'y1',
      rev: 4,
      ratio: 75.5,
      ok: true,
      empty: null,
      tags: ['a', 'b'],
      nested: { nestedKey: 12 },
    }
    const encoded = toFirestoreValue(sample)
    expect(fromFirestoreValue(encoded)).toEqual(sample)
  })

  it('evaluates daily check-in, tomorrow tip, unmarked days, recovery plan, and monthly report without duplicate firing', () => {
    // August 3, 2026 (Monday) 13:00 UTC -> July has records, Aug 2026 report triggers,
    // July 2..31 are unmarked, s1 is below 75% (0/1), and Aug 3 today is unlogged.
    const userData = makeBaseUser()
    const now = new Date('2026-08-03T13:00:00Z')
    const first = evaluateUserPushNotifications({
      userData,
      now,
      siteUrl: 'https://attendance-tracker.vercel.app',
    })

    expect(first.changed).toBe(true)
    const types = first.nextPrefs.notifications.map((n) => n.type)
    expect(types).toContain('daily_checkin')
    expect(types).toContain('tomorrow_tip')
    expect(types).toContain('unmarked_days')
    expect(types).toContain('recovery_plan')
    expect(types).toContain('monthly_report')
    // Outbound pushes are capped at 3 (with digest)
    expect(first.pushes).toHaveLength(3)
    expect(first.nextPrefs.lastPrompt).toBe('2026-08-03')
    expect(first.nextPrefs.reported['y12026-07']).toBe(true)

    // Re-running on the same day with updated prefs emits nothing
    const second = evaluateUserPushNotifications({
      userData: { ...userData, prefs: first.nextPrefs },
      now,
      siteUrl: 'https://attendance-tracker.vercel.app',
    })
    expect(second.changed).toBe(false)
    expect(second.pushes).toHaveLength(0)
  })

  it('sends push notifications via web-push and prunes 410 dead subscriptions', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    })
    const fakeServiceAccount = JSON.stringify({
      client_email: 'bot@test-proj.iam.gserviceaccount.com',
      private_key: privateKey,
    })

    const userDoc = makeBaseUser({
      prefs: {
        pushEnabled: true,
        timezone: 'UTC',
        pushSubscriptions: [
          { endpoint: 'https://push.example.test/live', keys: { p256dh: 'pk1', auth: 'ak1' }, updatedAt: 1000 },
          { endpoint: 'https://push.example.test/dead', keys: { p256dh: 'pk2', auth: 'ak2' }, updatedAt: 1000 },
        ],
        shownEvents: {},
        reported: {},
        notifications: [],
      },
    })

    const patchedBodies = []
    const jsonRes = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
    const fakeFetch = vi.fn(async (url, init = {}) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return jsonRes({ access_token: 'tok-123', expires_in: 3600 })
      }
      if (init.method === 'PATCH') {
        patchedBodies.push(JSON.parse(init.body))
        return jsonRes({})
      }
      return jsonRes({
        documents: [
          {
            name: 'projects/test-proj/databases/(default)/documents/users/u1',
            fields: toFirestoreValue(userDoc).mapValue.fields,
          },
        ],
      })
    })

    const sent = []
    const sendPush = vi.fn(async (sub, payload) => {
      if (sub.endpoint.endsWith('/dead')) {
        const err = new Error('Gone')
        err.statusCode = 410
        throw err
      }
      sent.push({ endpoint: sub.endpoint, payload })
    })

    const vapidKeys = generateVAPIDKeys()
    const summary = await runNotificationJob({
      projectId: 'test-proj',
      serviceAccountJson: fakeServiceAccount,
      vapidPublicKey: vapidKeys.publicKey,
      vapidPrivateKey: vapidKeys.privateKey,
      siteUrl: 'https://attendance-tracker.vercel.app',
      now: new Date('2026-07-06T13:00:00Z'),
      fetchImpl: fakeFetch,
      sendPush,
    })

    expect(summary.usersScanned).toBe(1)
    expect(summary.optedInUsers).toBe(1)
    expect(summary.pushesSent).toBeGreaterThan(0)
    expect(summary.deadEndpointsRemoved).toBe(1)
    expect(sent.every((s) => s.endpoint === 'https://push.example.test/live')).toBe(true)

    const patchedPrefs = fromFirestoreValue(patchedBodies[0].fields.prefs)
    expect(patchedPrefs.pushSubscriptions).toHaveLength(1)
    expect(patchedPrefs.pushSubscriptions[0].endpoint).toBe('https://push.example.test/live')
  })

  it('supports sendTest without mutating user attendance notification prefs and reports diagnostics', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    })
    const fakeServiceAccount = JSON.stringify({
      client_email: 'bot@test-proj.iam.gserviceaccount.com',
      private_key: privateKey,
    })
    const optedIn = makeBaseUser()
    const notOptedIn = makeBaseUser({ prefs: { pushSubscriptions: [] } })

    const jsonRes = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
    const fakeFetch = vi.fn(async (url, init = {}) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return jsonRes({ access_token: 'tok-123', expires_in: 3600 })
      }
      if (init.method === 'PATCH') {
        throw new Error('Should not patch prefs on clean sendTest run')
      }
      return jsonRes({
        documents: [
          {
            name: 'projects/test-proj/databases/(default)/documents/users/u-sub',
            fields: toFirestoreValue(optedIn).mapValue.fields,
          },
          {
            name: 'projects/test-proj/databases/(default)/documents/users/u-nosub',
            fields: toFirestoreValue(notOptedIn).mapValue.fields,
          },
        ],
      })
    })

    const sent = []
    const sendPush = vi.fn(async (sub, payload) => {
      sent.push({ sub, payload })
    })
    const vapidKeys = generateVAPIDKeys()
    const summary = await runNotificationJob({
      projectId: 'test-proj',
      serviceAccountJson: fakeServiceAccount,
      vapidPublicKey: vapidKeys.publicKey,
      vapidPrivateKey: vapidKeys.privateKey,
      sendTest: true,
      fetchImpl: fakeFetch,
      sendPush,
    })

    expect(summary.usersScanned).toBe(2)
    expect(summary.optedInUsers).toBe(1)
    expect(summary.noPushSubUsers).toBe(1)
    expect(summary.pushesSent).toBe(1)
    expect(sent[0].payload.tag).toBe('att-push-test')
  })
})
