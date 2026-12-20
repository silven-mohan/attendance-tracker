// SPDX-License-Identifier: MIT

import { describe, it, expect } from 'vitest'
import {
  stats,
  conducted,
  unmarkedDays,
  sanitizeRecord,
  snapshotRecord,
  migrateRecordsBeforeScheduleEdit,
  overallSummary,
  simulateSubject,
  csvCell,
  mergeUserData,
  simulateLeavePlan,
  validateBackupPayload,
  summarizePeriodSubjects,
  applyPeriodPercentages,
} from './calc'

function makeYear(overrides = {}) {
  return {
    id: 'y1',
    name: '2026 Sem 1',
    start: '2026-07-01',
    end: '2026-12-31',
    target: 75,
    subjects: [{ id: 's1', name: 'Math', color: '#ff6b6b' }],
    schedule: {
      1: [{ id: 's1', hours: 1 }],
      2: [{ id: 's1', hours: 1 }],
      3: [{ id: 's1', hours: 1 }],
      4: [{ id: 's1', hours: 1 }],
      5: [{ id: 's1', hours: 1 }],
    },
    holidays: [],
    records: {},
    ...overrides,
  }
}

describe('Phase 1 calculation and data invariants', () => {
  it('excludes past unlogged days from remaining and reports them as unmarked', () => {
    const y = makeYear()
    const res = stats(y, '2026-12-12')
    expect(res.all.total).toBe(132)
    expect(res.all.cond).toBe(0)
    expect(res.all.pct).toBeNull()
    expect(res.all.remaining).toBe(14)
    expect(res.all.unmarked).toBe(118)
    expect(unmarkedDays(y, '2026-12-12')).toHaveLength(118)
  })

  it('excludes unmarked past days from percentages while counting logged days', () => {
    const y = makeYear({
      records: {
        '2026-12-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-12-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
      },
    })
    const res = stats(y, '2026-12-12')
    expect(res.all.cond).toBe(2)
    expect(res.all.att).toBe(1)
    expect(res.all.pct).toBeCloseTo(50)
    expect(res.all.remaining).toBe(14)
    expect(res.all.unmarked).toBe(116)
  })

  it('ignores future attendance logs and allows future holiday/working marks', () => {
    const y = makeYear({
      holidays: [{ date: '2026-12-16', name: 'College Fest' }],
      records: {
        '2026-12-14': { status: 'normal', att: { s1: 1 } }, // future attendance should be ignored
        '2026-12-15': { status: 'holiday' }, // reduces remaining by 1
        '2026-12-16': { status: 'working' }, // public holiday overridden to working -> counts in remaining
      },
    })
    const res = stats(y, '2026-12-12')
    expect(res.all.cond).toBe(0)
    expect(res.all.att).toBe(0)
    // 14 weekdays in Dec 12..31, minus Dec 15 holiday = 13 (Dec 16 working keeps its 1 class)
    expect(res.all.remaining).toBe(13)

    const sanitizedFuture = sanitizeRecord(
      '2026-12-14',
      { status: 'working', cond: { s1: 1 }, att: { s1: 1 } },
      '2026-12-12'
    )
    expect(sanitizedFuture.att).toBeUndefined()
    expect(sanitizedFuture.status).toBe('working')
  })

  it('snapshots held counts on save and migrates existing records before a schedule edit', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-10',
      subjects: [
        { id: 's1', name: 'Math', color: '#ff6b6b' },
        { id: 's2', name: 'Physics', color: '#4dabf7' },
      ],
      schedule: {
        1: [{ id: 's1', hours: 1 }],
      },
      records: {
        '2026-07-06': { status: 'normal', cond: {}, att: { s1: 1 } },
      },
    })

    const migrated = migrateRecordsBeforeScheduleEdit(y)
    const edited = {
      ...migrated,
      schedule: {
        1: [{ id: 's2', hours: 2 }],
      },
    }

    expect(conducted(edited, '2026-07-06', 's1')).toBe(1)
    expect(conducted(edited, '2026-07-06', 's2')).toBe(0)

    const savedRec = snapshotRecord(
      y,
      '2026-07-06',
      { status: 'normal', cond: { s1: 1 }, att: { s1: 1 } },
      '2026-07-07'
    )
    expect(savedRec.condSnapshot).toBe(true)
    expect(savedRec.cond).toEqual({ s1: 1 })
    const afterDirectSaveEdit = {
      ...y,
      records: { '2026-07-06': savedRec },
      schedule: { 1: [{ id: 's2', hours: 2 }] },
    }
    expect(conducted(afterDirectSaveEdit, '2026-07-06', 's1')).toBe(1)
    expect(conducted(afterDirectSaveEdit, '2026-07-06', 's2')).toBe(0)
  })

  it('reflects at-risk per-subject minimums in overall status, message, and spare count', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-17',
      target: 75,
      subjects: [
        { id: 's1', name: 'Math', color: '#ff6b6b', minPct: 75 },
        { id: 's2', name: 'Physics', color: '#4dabf7', minPct: 85 },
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
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 0 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 0 }, condSnapshot: true },
        '2026-07-08': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
        '2026-07-09': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
        '2026-07-10': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
        '2026-07-13': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
        '2026-07-14': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
        '2026-07-15': { status: 'normal', cond: { s1: 1, s2: 1 }, att: { s1: 1, s2: 1 }, condSnapshot: true },
      },
    })
    // Math: 8/8, remaining 2 (total 10, min 75% => need 0, spare 2)
    // Physics: 6/8 (75%), remaining 2 (total 10, min 85% => need 3 > 2 => unreachable!)
    // Overall: 14/16 = 87.5%, remaining 4 (total 20, target 75% => need 1, overall spare 3)
    const st = stats(y, '2026-07-16')
    const summary = overallSummary(st)
    expect(summary.tone).toBe('bad')
    expect(summary.statusText).toBe('Target Unreachable')
    expect(summary.unreachable).toHaveLength(1)
    expect(summary.unreachable[0].name).toBe('Physics')
    expect(summary.safeSpare).toBeLessThan(0)

    // Case 2: Physics is reachable but below minPct (7/9, remaining 3, total 12, min 85% => need 4? ceil(10.2)=11-7=4 > 3; use minPct 80%: ceil(9.6)=10-7=3 <= 3, spare 0)
    const yWarn = makeYear({
      start: '2026-07-06',
      end: '2026-07-10',
      target: 75,
      subjects: [
        { id: 's1', name: 'Math', color: '#ff6b6b', minPct: 80 },
        { id: 's2', name: 'Physics', color: '#4dabf7', minPct: 85 },
      ],
      schedule: {
        1: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 2 },
        ],
        2: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 2 },
        ],
        3: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 2 },
        ],
        4: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 2 },
        ],
        5: [
          { id: 's1', hours: 2 },
          { id: 's2', hours: 2 },
        ],
      },
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 2, s2: 2 }, att: { s1: 2, s2: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 2, s2: 2 }, att: { s1: 2, s2: 1 }, condSnapshot: true },
        '2026-07-08': { status: 'normal', cond: { s1: 2, s2: 2 }, att: { s1: 2, s2: 2 }, condSnapshot: true },
      },
    })
    // Math: 6/6, remaining 4, total 10, min 80% -> need 2, spare 2
    // Physics: 4/6 (66.7%), remaining 4, total 10, min 85% -> ceil(8.5)=9 -> need 5 > 4! Change minPct to 80%: ceil(8)=8 -> need 4, spare 0!
    yWarn.subjects[1].minPct = 80
    const stWarn = stats(yWarn, '2026-07-09')
    const warnSummary = overallSummary(stWarn)
    expect(warnSummary.tone).toBe('warn')
    expect(warnSummary.statusText).toBe('Needs Focus')
    expect(warnSummary.below).toHaveLength(1)
    // Overall: 10/12 (83.3%), remaining 8, total 20, target 75% -> need 5, all.spare = 3, per-subject spare sum = 2 + 0 = 2
    expect(warnSummary.safeSpare).toBe(2)
  })

  it('recomputes advice metrics (need, spare, remaining) in per-subject simulator', () => {
    const s = { id: 's1', name: 'Math', cond: 8, att: 6, remaining: 4, target: 75, pct: 75, need: 3, spare: 1 }
    const miss1 = simulateSubject(s, { a: 0, m: 1 })
    expect(miss1.cond).toBe(9)
    expect(miss1.att).toBe(6)
    expect(miss1.pct).toBeCloseTo(66.6667, 2)
    expect(miss1.remaining).toBe(3)
    expect(miss1.need).toBe(3)
    expect(miss1.spare).toBe(0)

    const miss2 = simulateSubject(s, { a: 0, m: 2 })
    expect(miss2.remaining).toBe(2)
    expect(miss2.need).toBe(3)
    expect(miss2.spare).toBe(-1)
  })

  it('escapes quotes and neutralizes CSV formula injection', () => {
    expect(csvCell('CS "101"')).toBe('"CS ""101"""')
    expect(csvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"')
    expect(csvCell('+cmd')).toBe('"\'+cmd"')
    expect(csvCell('-1+1')).toBe('"\'-1+1"')
    expect(csvCell('@HYPERLINK("x")')).toBe('"\'@HYPERLINK(""x"")"')
  })

  it('never says "Attend the next 0 classes" when the term is over', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-07',
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const summary = overallSummary(stats(y, '2026-07-10'))
    expect(summary.tone).toBe('good')
    expect(summary.msg).not.toMatch(/Attend the next 0/i)
    expect(summary.msg).toMatch(/No remaining classes/i)
  })

  it('merges concurrent edits across two devices without dropping records', () => {
    const base = {
      rev: 1,
      activeId: 'y1',
      prefs: { season: 'auto', tone: 'auto' },
      years: [makeYear({ records: {} })],
    }
    const local = {
      rev: 1,
      activeId: 'y1',
      prefs: { season: 'winter', tone: 'auto' },
      years: [
        makeYear({
          records: { '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true } },
        }),
      ],
    }
    const remote = {
      rev: 2,
      activeId: 'y1',
      prefs: { season: 'auto', tone: 'dark' },
      years: [
        makeYear({
          records: { '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true } },
        }),
      ],
    }
    const merged = mergeUserData(base, local, remote)
    expect(merged.prefs.season).toBe('winter')
    expect(merged.prefs.tone).toBe('dark')
    expect(merged.years[0].records['2026-07-06']).toBeDefined()
    expect(merged.years[0].records['2026-07-07']).toBeDefined()
  })

  it('includes subject opening balances in stats() for mid-term starters', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-10',
      subjects: [{ id: 's1', name: 'Math', color: '#ff6b6b', initialHeld: 10, initialAttended: 8 }],
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const st = stats(y, '2026-07-07')
    expect(st.all.cond).toBe(11)
    expect(st.all.att).toBe(9)
    expect(st.all.remaining).toBe(4)
    expect(st.all.total).toBe(15)
  })

  it('simulates planned future leave dates without mutating records', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-10',
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const plan = simulateLeavePlan(y, ['2026-07-08', '2026-07-09'], '2026-07-07')
    expect(plan.missedTotal).toBe(2)
    expect(plan.all.cond).toBe(3)
    expect(plan.all.att).toBe(1)
    expect(plan.all.remaining).toBe(2)
  })

  it('validates JSON backup payloads before restoring', () => {
    expect(() => validateBackupPayload(null)).toThrow()
    const clean = validateBackupPayload({ years: [makeYear()], activeId: 'missing', prefs: { tone: 'dark' } })
    expect(clean.activeId).toBe('y1')
    expect(clean.prefs.tone).toBe('dark')
  })

  it('merges pushSubscriptions across devices without dropping either endpoint', () => {
    const base = {
      rev: 1,
      activeId: 'y1',
      prefs: {
        pushSubscriptions: [{ endpoint: 'https://push/dev1', keys: { p256dh: 'a', auth: 'b' }, updatedAt: 100 }],
      },
      years: [],
    }
    const local = {
      ...base,
      prefs: {
        pushSubscriptions: [
          { endpoint: 'https://push/dev1', keys: { p256dh: 'a', auth: 'b' }, updatedAt: 100 },
          { endpoint: 'https://push/dev2', keys: { p256dh: 'c', auth: 'd' }, updatedAt: 200 },
        ],
      },
    }
    const remote = {
      ...base,
      prefs: {
        pushSubscriptions: [
          { endpoint: 'https://push/dev1', keys: { p256dh: 'a', auth: 'b' }, updatedAt: 100 },
          { endpoint: 'https://push/dev3', keys: { p256dh: 'e', auth: 'f' }, updatedAt: 300 },
        ],
      },
    }
    const merged = mergeUserData(base, local, remote)
    const endpoints = merged.prefs.pushSubscriptions.map((s) => s.endpoint)
    expect(endpoints).toContain('https://push/dev1')
    expect(endpoints).toContain('https://push/dev2')
    expect(endpoints).toContain('https://push/dev3')
  })

  it('removes a single class via cond[sid]=0 without affecting other classes on that day', () => {
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-10',
      subjects: [
        { id: 's1', name: 'Math', color: '#ff6b6b' },
        { id: 's2', name: 'Physics', color: '#4dabf7' },
      ],
      schedule: {
        1: [
          { id: 's1', hours: 1 },
          { id: 's2', hours: 2 },
        ],
      },
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 0, s2: 2 }, att: { s2: 2 }, condSnapshot: true },
      },
    })
    const res = stats(y, '2026-07-06')
    expect(res.rows.find((r) => r.id === 's1').cond).toBe(0)
    expect(res.rows.find((r) => r.id === 's2').cond).toBe(2)
    expect(res.rows.find((r) => r.id === 's2').att).toBe(2)
    expect(res.all.pct).toBeCloseTo(100)
  })

  it('summarizes and applies attendance percentages over a period while respecting holidays and skipLogged', () => {
    // 2026-07-06 (Mon) .. 2026-07-17 (Fri): 10 weekdays; 2026-07-08 is a holiday -> 9 active days.
    const y = makeYear({
      start: '2026-07-06',
      end: '2026-07-31',
      holidays: [{ date: '2026-07-08', name: 'Midterm Break' }],
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const summaryAll = summarizePeriodSubjects(y, '2026-07-06', '2026-07-17', '2026-07-20', false)
    expect(summaryAll.activeDays).toBe(9)
    expect(summaryAll.subjects[0].scheduledHeld).toBe(9)
    expect(summaryAll.subjects[0].currentHeld).toBe(1)

    const summarySkip = summarizePeriodSubjects(y, '2026-07-06', '2026-07-17', '2026-07-20', true)
    expect(summarySkip.activeDays).toBe(8)
    expect(summarySkip.subjects[0].scheduledHeld).toBe(8)

    // Apply 75% over all 9 active days (round(0.75 * 9) = 7 attended of 9)
    const applied = applyPeriodPercentages(y, {
      fromDate: '2026-07-06',
      toDate: '2026-07-17',
      entries: { s1: { pct: 75 } },
      today: '2026-07-20',
    })
    expect(applied.daysUpdated).toBe(9)
    expect(applied.applied[0].held).toBe(9)
    expect(applied.applied[0].att).toBe(7)
    expect(applied.records['2026-07-08']).toBeUndefined()

    const updatedStats = stats({ ...y, records: applied.records }, '2026-07-17')
    expect(updatedStats.all.cond).toBe(9)
    expect(updatedStats.all.att).toBe(7)
  })
})
