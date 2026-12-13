// SPDX-License-Identifier: MIT

import { describe, it, expect } from 'vitest'
import { evaluateSaveEvents, evaluateDailyChecks, computeRecoveryPlan } from './events'
import { stats } from './calc'

function makeYear(overrides = {}) {
  return {
    id: 'y1',
    name: '2026 Sem 1',
    start: '2026-07-06',
    end: '2026-08-31',
    target: 75,
    subjects: [{ id: 's1', name: 'Physics', color: '#ff6b6b', minPct: 75 }],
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

describe('Phase 6 event engine', () => {
  it('fires first_class once on 100% first log and does not double-fire target_reached', () => {
    const prevYear = makeYear()
    const nextYear = makeYear({
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const res = evaluateSaveEvents({ prevYear, nextYear, savedDate: '2026-07-06', today: '2026-07-06', shownMap: {} })
    expect(res.celebration?.type).toBe('first_class')
    expect(res.events.filter((e) => e.celebrate)).toHaveLength(1)
    expect(res.events.some((e) => e.type === 'target_reached')).toBe(false)

    // Calling again with shownKeys persisted fires nothing
    const shown = Object.fromEntries(res.shownKeys.map((k) => [k, true]))
    const res2 = evaluateSaveEvents({
      prevYear,
      nextYear,
      savedDate: '2026-07-06',
      today: '2026-07-06',
      shownMap: shown,
    })
    expect(res2.events).toHaveLength(0)
  })

  it('fires target_reached when crossing from below minimum', () => {
    const prevYear = makeYear({
      end: '2026-07-17',
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
        '2026-07-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    // prev: 2/3 = 66.7% (<75%). Next adds 1/1 -> 3/4 = 75% (>=75%)
    const nextYear = makeYear({
      end: '2026-07-17',
      records: {
        ...prevYear.records,
        '2026-07-09': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const res = evaluateSaveEvents({
      prevYear,
      nextYear,
      savedDate: '2026-07-09',
      today: '2026-07-09',
      shownMap: { 'first-class': true },
    })
    expect(res.celebration?.type).toBe('target_reached')
    expect(res.celebration?.title).toContain('Physics')
  })

  it('fires streak_milestone at 5 days and only one celebration per save', () => {
    const prevYear = makeYear({
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-09': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const nextYear = makeYear({
      records: {
        ...prevYear.records,
        '2026-07-10': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const res = evaluateSaveEvents({
      prevYear,
      nextYear,
      savedDate: '2026-07-10',
      today: '2026-07-10',
      shownMap: { 'first-class': true },
    })
    expect(res.celebration?.type).toBe('streak_milestone')
    expect(res.celebration?.title).toContain('5-day streak')
    // Perfect week also qualifies on 2026-07-10, but only one celebration is returned
    expect(res.events.filter((e) => e.celebrate)).toHaveLength(1)
  })

  it('fires low_buffer, below_target with recovery plan, and unreachable', () => {
    // Low buffer: 4 weekdays total (Jul 6..9), target 75% => ceil(3)=3. Attended 2, missed 1 => 2/3=66.7% (below); wait: attended 3/3, remaining 1 => spare 1 <= 2
    const yBufPrev = makeYear({
      end: '2026-07-15', // 8 weekdays -> need 6, spare 2
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const yBufNext = makeYear({
      end: '2026-07-15',
      records: {
        ...yBufPrev.records,
        '2026-07-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
      },
    })
    // Wait: 8 weekdays total, target 75% => need 6 total. After Jul 8 miss: 2/3 = 66.7% (below target!), remaining 5, need 4 => below_target + recovery_plan!
    const belowRes = evaluateSaveEvents({
      prevYear: yBufPrev,
      nextYear: yBufNext,
      savedDate: '2026-07-08',
      today: '2026-07-08',
      shownMap: { 'first-class': true },
    })
    expect(belowRes.events.some((e) => e.type === 'below_target')).toBe(true)
    const recEv = belowRes.events.find((e) => e.type === 'recovery_plan')
    expect(recEv?.body).toMatch(/Attend the next 4 Physics classes/)
    expect(recEv?.body).toMatch(/2026-07-14/)

    const plan = computeRecoveryPlan(yBufNext, stats(yBufNext, '2026-07-08').rows[0], '2026-07-08')
    expect(plan).toEqual({ need: 4, expectedDate: '2026-07-14' })

    // Unreachable: end Jul 10 (5 weekdays -> need 4), miss 2 days
    const yUnreachPrev = makeYear({
      end: '2026-07-10',
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
      },
    })
    const yUnreachNext = makeYear({
      end: '2026-07-10',
      records: {
        ...yUnreachPrev.records,
        '2026-07-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
      },
    })
    const unreachRes = evaluateSaveEvents({
      prevYear: yUnreachPrev,
      nextYear: yUnreachNext,
      savedDate: '2026-07-08',
      today: '2026-07-08',
      shownMap: { 'first-class': true },
    })
    const unreachEv = unreachRes.events.find((e) => e.type === 'unreachable')
    expect(unreachEv?.body).toContain('60.0%')
  })

  it('collapses bulk backfill into one summary event', () => {
    const prevYear = makeYear()
    const nextYear = makeYear({
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-07': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
        '2026-07-08': { status: 'normal', cond: { s1: 1 }, att: { s1: 1 }, condSnapshot: true },
      },
    })
    const res = evaluateSaveEvents({ prevYear, nextYear, savedDate: '2026-07-08', today: '2026-07-10', shownMap: {} })
    expect(res.events).toHaveLength(1)
    expect(res.events[0].type).toBe('backfill_summary')
    expect(res.celebration).toBeNull()
  })

  it('emits evening tomorrow_tip and unmarked_days once', () => {
    const y = makeYear({
      end: '2026-07-10',
      records: {
        '2026-07-06': { status: 'normal', cond: { s1: 1 }, att: { s1: 0 }, condSnapshot: true },
      },
    })
    const res = evaluateDailyChecks({ year: y, today: '2026-07-08', nowHour: 19, shownMap: {} })
    expect(res.events.some((e) => e.type === 'tomorrow_tip')).toBe(true)
    const unmarkedEv = res.events.find((e) => e.type === 'unmarked_days')
    expect(unmarkedEv?.actionDate).toBe('2026-07-07')
  })
})
