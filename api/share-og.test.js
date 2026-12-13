// SPDX-License-Identifier: MIT

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { generateKeyPairSync } from 'node:crypto'
import {
  fetchShareMetadata,
  getFirestoreAccessToken,
  injectShareMeta,
  parseFirestoreShare,
  resetShareOgTokenCache,
} from './share-og'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Phase 7 share OG tag injection', () => {
  it('parses non-personal share metadata from Firestore REST payload', () => {
    const meta = parseFirestoreShare({
      fields: {
        ownerUid: { stringValue: 'secret-uid' },
        year: {
          mapValue: {
            fields: {
              name: { stringValue: 'CSE Sem 5 & <Lab>' },
              start: { stringValue: '2026-07-01' },
              end: { stringValue: '2026-12-20' },
              target: { integerValue: '80' },
              subjects: { arrayValue: { values: [{ mapValue: {} }, { mapValue: {} }] } },
              holidays: { arrayValue: { values: [{ mapValue: {} }] } },
            },
          },
        },
      },
    })
    expect(meta).toEqual({
      name: 'CSE Sem 5 & <Lab>',
      start: '2026-07-01',
      end: '2026-12-20',
      target: 80,
      subjectCount: 2,
      holidayCount: 1,
    })
  })

  it('injects noindex and escaped share OG tags with zero personal data', () => {
    const baseHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    const out = injectShareMeta(baseHtml, {
      shareId: 'AbCdEfGh1234567890',
      shareMeta: {
        name: 'Sem 5 <ECE>',
        start: '2026-07-01',
        end: '2026-12-20',
        target: 75,
        subjectCount: 5,
        holidayCount: 3,
      },
      siteUrl: 'https://track.example.com',
    })

    expect(out).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(out).toContain(
      '<meta property="og:title" content="Sem 5 &lt;ECE&gt; — Shared Timetable · Attendance Tracker" />'
    )
    expect(out).toContain('<meta property="og:url" content="https://track.example.com/s/AbCdEfGh1234567890" />')
    expect(out).toContain('<meta property="og:image" content="https://track.example.com/og-image.png" />')
    expect(out).toContain('Import Sem 5 &lt;ECE&gt; (5 subjects, 2026-07-01 to 2026-12-20, 75% target)')
  })

  describe('App Check service-account auth support', () => {
    beforeEach(() => {
      resetShareOgTokenCache()
    })

    it('falls back to unauthenticated Firestore REST fetch when service account is not configured', async () => {
      const mockFetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          fields: {
            year: {
              mapValue: {
                fields: {
                  name: { stringValue: 'B.Tech Sem 3' },
                  target: { integerValue: '75' },
                  subjects: { arrayValue: { values: [] } },
                  holidays: { arrayValue: { values: [] } },
                },
              },
            },
          },
        }),
      }))

      const meta = await fetchShareMetadata({
        shareId: 'AbCdEfGh1234567890',
        projectId: 'demo-proj',
        serviceAccountJson: '',
        fetchImpl: mockFetch,
      })

      expect(meta?.name).toBe('B.Tech Sem 3')
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(mockFetch.mock.calls[0][1].headers).toEqual({})
    })

    it('exchanges service-account JWT for an OAuth2 Bearer token and caches it', async () => {
      const { privateKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
      })
      const saJson = JSON.stringify({
        client_email: 'og-reader@demo-proj.iam.gserviceaccount.com',
        private_key: privateKey,
      })
      const mockFetch = vi.fn(async (url) => {
        if (url === 'https://oauth2.googleapis.com/token') {
          return {
            ok: true,
            json: async () => ({ access_token: 'ya29.test-token', expires_in: 3600 }),
          }
        }
        return {
          ok: true,
          json: async () => ({
            fields: {
              year: {
                mapValue: {
                  fields: {
                    name: { stringValue: 'Secured Share' },
                    target: { integerValue: '80' },
                    subjects: { arrayValue: { values: [{ mapValue: {} }] } },
                    holidays: { arrayValue: { values: [] } },
                  },
                },
              },
            },
          }),
        }
      })

      const now = Date.now()
      const token1 = await getFirestoreAccessToken(saJson, mockFetch, now)
      const token2 = await getFirestoreAccessToken(saJson, mockFetch, now + 10_000)
      expect(token1).toBe('ya29.test-token')
      expect(token2).toBe('ya29.test-token')
      expect(mockFetch).toHaveBeenCalledTimes(1)

      const meta = await fetchShareMetadata({
        shareId: 'AbCdEfGh1234567890',
        projectId: 'demo-proj',
        serviceAccountJson: saJson,
        fetchImpl: mockFetch,
      })
      expect(meta?.name).toBe('Secured Share')
      expect(mockFetch).toHaveBeenCalledTimes(2)
      expect(mockFetch.mock.calls[1][1].headers.Authorization).toBe('Bearer ya29.test-token')
    })
  })
})
