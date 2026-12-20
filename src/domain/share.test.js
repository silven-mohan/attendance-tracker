// SPDX-License-Identifier: MIT

import { describe, it, expect } from 'vitest'
import {
  SHARE_SCHEMA_VERSION,
  generateShareId,
  isValidShareId,
  extractShareRoute,
  buildShareSnapshot,
  buildImportedYear,
  isInAppBrowser,
  shareUrlFor,
  encodeInlineShare,
  decodeInlineShare,
  inlineShareUrlFor,
} from './share'

describe('Phase 5 structure sharing helpers', () => {
  it('generates cryptographically random URL-safe IDs >= 16 characters', () => {
    const a = generateShareId()
    const b = generateShareId()
    expect(a.length).toBeGreaterThanOrEqual(16)
    expect(isValidShareId(a)).toBe(true)
    expect(a).not.toBe(b)
    expect(isValidShareId('too-short')).toBe(false)
    expect(isValidShareId('bad/chars/here/12345')).toBe(false)
  })

  it('parses /s/{shareId} routes and flags invalid IDs', () => {
    expect(extractShareRoute('/')).toBeNull()
    expect(extractShareRoute('/s/short')).toEqual({ id: 'short', valid: false })
    const id = generateShareId()
    expect(extractShareRoute(`/s/${id}`)).toEqual({ id, valid: true })
  })

  it('strips attendance records, user identity, and preferences from share snapshots', () => {
    const year = {
      id: 'y_secret',
      name: 'Sem 4 CSE',
      start: '2026-01-05',
      end: '2026-05-15',
      target: 80,
      email: 'student@uni.edu',
      displayName: 'Alice',
      prefs: { season: 'winter' },
      subjects: [
        { id: 's1', name: 'Compilers', color: '#ff6b6b', minPct: 85, initialHeld: 12, initialAttended: 10 },
        { id: 's2', name: 'Networks', color: '#4dabf7', initialHeld: 5, initialAttended: 4 },
      ],
      schedule: {
        1: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 1 },
        ],
        6: [{ id: 'deleted', hours: 1 }],
      },
      holidays: [{ date: '2026-01-26', name: 'Republic Day' }],
      records: {
        '2026-01-05': { status: 'normal', cond: { s1: 2 }, att: { s1: 1 } },
      },
    }

    const snap = buildShareSnapshot(year)
    expect(Object.keys(snap).sort()).toEqual(['end', 'holidays', 'name', 'schedule', 'start', 'subjects', 'target'])
    expect(snap.records).toBeUndefined()
    expect(snap.email).toBeUndefined()
    expect(snap.displayName).toBeUndefined()
    expect(snap.prefs).toBeUndefined()
    expect(snap.schedule['6']).toBeUndefined()
    expect(snap.subjects[0].minPct).toBe(85)
    expect(snap.subjects[0].initialHeld).toBeUndefined()
    expect(snap.subjects[0].initialAttended).toBeUndefined()
    expect(snap.subjects[1].minPct).toBeUndefined()
    expect(snap.subjects[1].initialHeld).toBeUndefined()
  })

  it('imports a shared year with fresh subject IDs, remapped schedule, and empty records', () => {
    const snap = buildShareSnapshot({
      name: 'Sem 4 CSE',
      start: '2026-01-05',
      end: '2026-05-15',
      target: 80,
      subjects: [{ id: 'orig1', name: 'Compilers', color: '#ff6b6b', minPct: 85 }],
      schedule: { 1: [{ id: 'orig1', hours: 2 }] },
      holidays: [{ date: '2026-01-26', name: 'Republic Day' }],
    })

    const imported = buildImportedYear(snap)
    expect(imported.id).toBeTruthy()
    expect(imported.records).toEqual({})
    expect(imported.subjects).toHaveLength(1)
    expect(imported.subjects[0].id).not.toBe('orig1')
    expect(imported.subjects[0].minPct).toBe(85)
    expect(imported.schedule[1]).toEqual([{ id: imported.subjects[0].id, hours: 2 }])
    expect(imported.holidays).toEqual([{ date: '2026-01-26', name: 'Republic Day' }])
  })

  it('detects WhatsApp and Instagram in-app browsers', () => {
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 WhatsApp/2.24.1')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 310.0.0')).toBe(true)
    expect(isInAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile Safari/537.36')).toBe(false)
    expect(SHARE_SCHEMA_VERSION).toBe(1)
    expect(shareUrlFor('AbCdEfGh12345678', 'https://att.example.com')).toBe(
      'https://att.example.com/s/AbCdEfGh12345678'
    )

    const url = inlineShareUrlFor(
      {
        name: 'Sem 4',
        start: '2026-01-05',
        end: '2026-05-15',
        target: 75,
        subjects: [{ id: 's1', name: 'DBMS', color: '#ff6b6b' }],
        schedule: { 1: [{ id: 's1', hours: 1 }] },
        holidays: [],
      },
      'https://att.example.com'
    )
    const hash = url.slice(url.indexOf('#'))
    const parsed = extractShareRoute('/', hash)
    expect(parsed.valid).toBe(true)
    expect(parsed.inlineYear.name).toBe('Sem 4')
    expect(decodeInlineShare('corrupt!!!')).toBeNull()
    expect(encodeInlineShare({ name: 'X', subjects: [] })).toBeTruthy()
  })
})
