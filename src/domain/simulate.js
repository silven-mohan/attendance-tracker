// SPDX-License-Identifier: MIT

import { conducted, holidayDateSet, iso } from './dates.js'
import { stats } from './stats.js'

/** Compute overall status, message, at-risk subjects, and safe spare count. */
export function overallSummary({ rows, all }, sim = { a: 0, m: 0 }) {
  const t = all.target
  const simA = Math.max(0, sim?.a || 0)
  const simM = Math.max(0, sim?.m || 0)
  const isSim = simA + simM > 0

  const cond = isSim ? all.cond + simA + simM : all.cond
  const att = isSim ? all.att + simA : all.att
  const remaining = isSim ? Math.max(0, all.remaining - simA - simM) : all.remaining
  const trackedTotal = cond + remaining
  const need = isSim ? Math.max(0, Math.ceil((t * trackedTotal) / 100) - att) : all.need
  const rawSpare = isSim ? remaining - need : all.spare
  const p = cond > 0 ? (att / cond) * 100 : null

  const unreachable = rows.filter((r) => r.cond > 0 && r.need > r.remaining)
  const below = rows.filter((r) => r.cond > 0 && r.pct < r.target && r.need <= r.remaining)
  const perSubSpareSum = rows.reduce((sum, r) => sum + Math.max(0, r.spare), 0)

  let safeSpare = rawSpare
  if (!isSim) {
    if (all.need > all.remaining) {
      safeSpare = all.remaining - all.need
    } else if (unreachable.length > 0) {
      safeSpare = Math.min(...unreachable.map((r) => r.spare))
    } else {
      safeSpare = Math.min(all.spare, perSubSpareSum)
    }
  }

  let tone = 'good'
  let statusText = 'On Track'
  if (isSim) {
    tone =
      cond === 0
        ? 'neutral'
        : need > remaining
          ? 'bad'
          : p >= t && unreachable.length === 0
            ? below.length > 0
              ? 'warn'
              : 'good'
            : 'warn'
    statusText =
      p != null && p >= t && unreachable.length === 0 && below.length === 0
        ? 'Simulated Safe'
        : p != null && p >= t && unreachable.length === 0
          ? 'Simulated Needs Focus'
          : 'Simulated Below Target'
  } else if (all.cond === 0) {
    tone = 'neutral'
    statusText = 'Awaiting First Log'
  } else if (all.need > all.remaining || unreachable.length > 0) {
    tone = 'bad'
    statusText = 'Target Unreachable'
  } else if (p < t || below.length > 0) {
    tone = 'warn'
    statusText = 'Needs Focus'
  }

  let msg
  if (cond === 0) {
    msg = 'Log your first day to see your live percentage and missable class buffer.'
  } else if (need > remaining) {
    msg =
      remaining === 0
        ? `Term ended at ${p.toFixed(1)}% — ${need} short of ${t}%.`
        : `Even attending every remaining class leaves you ${need - remaining} short of ${t}%.`
  } else if (!isSim && unreachable.length > 0) {
    const names = unreachable.map((r) => r.name).join(', ')
    msg = `${names} cannot reach ${unreachable.length === 1 ? `${unreachable[0].target}%` : 'its minimum'} anymore${p >= t ? `, even though overall is ${p.toFixed(1)}%` : ''}.`
  } else if (!isSim && below.length > 0) {
    if (p >= t) {
      msg =
        below.length === 1
          ? `Overall is ${p.toFixed(1)}%, but ${below[0].name} (${below[0].pct.toFixed(1)}% / ${below[0].target}%) needs ${below[0].need} more.`
          : `Overall is ${p.toFixed(1)}%, but ${below.length} subjects are below target: ${below.map((r) => r.name).join(', ')}.`
    } else {
      msg = `Attend the next ${need} classes to reach ${t}% overall (${below.map((r) => `${r.name} needs ${r.need}`).join(', ')}).`
    }
  } else if (remaining === 0) {
    msg = `No remaining classes — finished at ${p.toFixed(1)}%, meeting your ${t}% target.`
  } else if (safeSpare > 0) {
    msg = `You can miss ${safeSpare} more of ${remaining} remaining classes and still hit ${t}%${!isSim && safeSpare < all.spare ? ' across all subjects' : ''}.`
  } else if (need === 0) {
    msg = `Right on ${t}% — attend every remaining class to stay on target.`
  } else {
    msg = `Attend the next ${need} classes to reach ${t}%.`
  }

  return {
    isSim,
    cond,
    att,
    remaining,
    need,
    pct: p,
    safeSpare,
    tone,
    statusText,
    msg,
    unreachable,
    below,
  }
}

/** Recompute simulated per-subject attendance %, remaining, need, and spare counts. */
export function simulateSubject(s, sim = { a: 0, m: 0 }) {
  const a = Math.max(0, sim?.a || 0)
  const m = Math.max(0, sim?.m || 0)
  const cond = s.cond + a + m
  const att = s.att + a
  const remaining = Math.max(0, s.remaining - a - m)
  const trackedTotal = cond + remaining
  const need = Math.max(0, Math.ceil((s.target * trackedTotal) / 100) - att)
  return {
    cond,
    att,
    remaining,
    pct: cond > 0 ? (att / cond) * 100 : null,
    need,
    spare: remaining - need,
  }
}

function simulateSubjectWithMeta(r, missedClasses) {
  if (!missedClasses) return r
  const sim = simulateSubject(r, { a: 0, m: missedClasses })
  return { ...r, ...sim, missedPlanned: missedClasses }
}

/** Simulate missing every class on a list of future dates (>= today) and return per-subject & overall impact. */
export function simulateLeavePlan(y, leaveDates = [], today = iso(new Date())) {
  const uniqueDates = [
    ...new Set((leaveDates || []).filter((d) => d && d >= today && d >= y.start && d <= y.end)),
  ].sort()
  if (uniqueDates.length === 0) {
    const base = stats(y, today)
    return { dates: [], missedTotal: 0, ...base, summary: overallSummary(base) }
  }
  const holSet = holidayDateSet(y)
  const simYear = structuredClone(y)
  simYear.records = { ...(simYear.records || {}) }
  const missedBySub = Object.fromEntries((y.subjects || []).map((s) => [s.id, 0]))
  let missedTotal = 0

  for (const d of uniqueDates) {
    const r = simYear.records[d]
    if (r?.status === 'holiday') continue
    for (const s of y.subjects || []) {
      const c = conducted(y, d, s.id, holSet)
      if (c > 0) {
        missedBySub[s.id] += c
        missedTotal += c
      }
    }
  }

  const base = stats(y, today)
  const rows = base.rows.map((r) => simulateSubjectWithMeta(r, missedBySub[r.id] || 0))
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
  const allCond = sum('cond')
  const allAtt = sum('att')
  const allRem = sum('remaining')
  const allTracked = allCond + allRem
  const allNeed = Math.max(0, Math.ceil((base.all.target * allTracked) / 100) - allAtt)
  const all = {
    ...base.all,
    cond: allCond,
    att: allAtt,
    remaining: allRem,
    pct: allCond > 0 ? (allAtt / allCond) * 100 : null,
    need: allNeed,
    spare: allRem - allNeed,
  }
  return {
    dates: uniqueDates,
    missedTotal,
    missedBySub,
    rows,
    all,
    summary: overallSummary({ rows, all }),
  }
}
