import { describe, it, expect } from 'vitest'
import { injectShareMeta, parseFirestoreShare } from '../api/share-og'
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
    expect(out).toContain('<meta property="og:title" content="Sem 5 &lt;ECE&gt; — Shared Timetable · Attendance Tracker" />')
    expect(out).toContain('<meta property="og:url" content="https://track.example.com/s/AbCdEfGh1234567890" />')
    expect(out).toContain('<meta property="og:image" content="https://track.example.com/og-image.png" />')
    expect(out).toContain('Import Sem 5 &lt;ECE&gt; (5 subjects, 2026-07-01 to 2026-12-20, 75% target)')
  })
})
