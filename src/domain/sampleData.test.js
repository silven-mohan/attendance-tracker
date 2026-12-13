// SPDX-License-Identifier: MIT

import { describe, it, expect } from 'vitest'
import { buildSampleWorkspace, DEMO_SUBJECTS } from './sampleData'
import { overallSummary, stats, unmarkedDays } from './calc'
import { computeRecoveryPlan } from './events'

describe('B.Tech CSE Sample Workspace', () => {
  it('populates all 7 required B.Tech CSE subjects with 75% default target', () => {
    const today = '2026-12-13'
    const ws = buildSampleWorkspace(today)
    const y = ws.years[0]
    expect(y.target).toBe(75)
    expect(y.subjects).toHaveLength(7)
    expect(y.subjects.map((s) => s.code)).toEqual(DEMO_SUBJECTS.map((s) => s.code))
    expect(y.subjects.filter((s) => s.type === 'Theory')).toHaveLength(5)
    expect(y.subjects.filter((s) => s.type === 'Laboratory')).toHaveLength(2)
  })

  it('produces realistic attendance records, unmarked days, and recovery plans', () => {
    const today = '2026-12-13'
    const ws = buildSampleWorkspace(today)
    const y = ws.years[0]
    const st = stats(y, today)
    expect(st.all.cond).toBeGreaterThan(30)
    expect(st.all.att).toBeGreaterThan(20)
    expect(st.all.remaining).toBeGreaterThan(30)
    expect(unmarkedDays(y, today).length).toBeGreaterThanOrEqual(1)

    const summary = overallSummary(st)
    expect(['good', 'warn', 'bad']).toContain(summary.tone)

    const lowSub = st.rows.find((r) => r.pct != null && r.pct < r.target)
    expect(lowSub).toBeDefined()
    const plan = computeRecoveryPlan(y, lowSub, today)
    expect(plan).toBeTruthy()
    expect(plan.need).toBeGreaterThan(0)
  })
})
