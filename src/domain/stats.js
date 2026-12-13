// SPDX-License-Identifier: MIT

import { conducted, days, holidayDateSet, iso, loggedOnDate } from './dates.js'

export function tally(y, pred = () => true, today = iso(new Date()), includeInitial = false) {
  const holSet = holidayDateSet(y)
  const rows = (y.subjects || []).map((s) => {
    const initH = includeInitial ? Math.max(0, Math.round(Number(s.initialHeld) || 0)) : 0
    const initA = includeInitial ? Math.min(initH, Math.max(0, Math.round(Number(s.initialAttended) || 0))) : 0
    return { ...s, total: initH, cond: initH, att: initA, remaining: 0, unmarked: 0 }
  })
  for (const d of days(y)) {
    const r = (y.records || {})[d]
    const isLogged = loggedOnDate(r, d, today)
    const inScope = pred(d)
    const ok = isLogged && inScope
    rows.forEach((s) => {
      const c = conducted(y, d, s.id, holSet)
      if (inScope) s.total += c
      if (ok) {
        s.cond += c
        if (r.status !== 'holiday') s.att += Math.min(c, r.att?.[s.id] ?? 0)
      } else if (inScope && !isLogged && c > 0) {
        if (d < today) s.unmarked += c
        else s.remaining += c
      }
    })
  }
  return rows
}

export const subjectTarget = (y, s) => {
  const v = Number(s?.minPct)
  return Number.isFinite(v) && v >= 1 && v <= 100 ? v : Number(y.target) || 75
}

export function stats(y, today = iso(new Date())) {
  const rawTarget = Number(y.target)
  const t = Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 100 ? rawTarget : 75
  const fin = (s, targetPct) => {
    const trackedTotal = s.cond + s.remaining
    const need = Math.max(0, Math.ceil((targetPct * trackedTotal) / 100) - s.att)
    return {
      ...s,
      target: targetPct,
      remaining: s.remaining,
      unmarked: s.unmarked,
      pct: s.cond ? (s.att / s.cond) * 100 : null,
      need,
      spare: s.remaining - need,
    }
  }
  const rows = tally(y, () => true, today, true).map((s) => fin(s, subjectTarget(y, s)))
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
  return {
    rows,
    all: fin(
      {
        total: sum('total'),
        cond: sum('cond'),
        att: sum('att'),
        remaining: sum('remaining'),
        unmarked: sum('unmarked'),
      },
      t
    ),
  }
}

/** Return past dates (< today) that have scheduled classes but no attendance/holiday log. */
export function unmarkedDays(y, today = iso(new Date())) {
  const holSet = holidayDateSet(y)
  const out = []
  for (const d of days(y)) {
    if (d >= today) break
    const r = (y.records || {})[d]
    if (loggedOnDate(r, d, today)) continue
    const held = (y.subjects || []).reduce((a, s) => a + conducted(y, d, s.id, holSet), 0)
    if (held > 0) out.push(d)
  }
  return out
}

/** Strip attendance counts when saving a future date while preserving holiday/working marks. */
export function sanitizeRecord(date, r, today = iso(new Date())) {
  if (!r) return null
  if (date > today) {
    const status = r.status || 'normal'
    const hasCond = r.cond && Object.keys(r.cond).length > 0
    if (status === 'normal' && !hasCond) return null
    return { status, ...(hasCond ? { cond: { ...r.cond } } : {}) }
  }
  return r
}

/** Snapshot conducted class counts per subject onto a logged non-holiday record. */
export function snapshotRecord(y, date, r, today = iso(new Date())) {
  const clean = sanitizeRecord(date, r, today)
  if (!clean || date > today || clean.status === 'holiday') return clean
  const eff = { ...y, records: { ...(y.records || {}), [date]: clean } }
  const nextCond = { ...(clean.cond || {}) }
  for (const s of y.subjects || []) {
    if (nextCond[s.id] == null) {
      const c = conducted(eff, date, s.id)
      if (c > 0) nextCond[s.id] = c
    }
  }
  const hasAny = Object.keys(nextCond).length > 0 || Object.keys(clean.att || {}).length > 0
  return hasAny ? { ...clean, cond: nextCond, condSnapshot: true } : clean
}

/** Freeze conducted counts on all existing logged non-holiday days before a schedule edit. */
export function migrateRecordsBeforeScheduleEdit(y, today = iso(new Date())) {
  if (!y?.records) return y
  let changed = false
  const nextRecords = {}
  for (const [d, r] of Object.entries(y.records)) {
    if (loggedOnDate(r, d, today) && r.status !== 'holiday' && !r.condSnapshot) {
      nextRecords[d] = snapshotRecord(y, d, r, today)
      changed = true
    } else {
      nextRecords[d] = r
    }
  }
  return changed ? { ...y, records: nextRecords } : y
}

// Per-subject cumulative attendance % timeline for sparklines
export function subjectSparklines(y, today = iso(new Date())) {
  const holSet = holidayDateSet(y)
  const map = Object.fromEntries((y.subjects || []).map((s) => [s.id, { cond: 0, att: 0, pts: [] }]))
  for (const d of days(y)) {
    if (d > today) break
    const r = (y.records || {})[d]
    if (!loggedOnDate(r, d, today) || r?.status === 'holiday') continue
    for (const s of y.subjects || []) {
      const c = conducted(y, d, s.id, holSet)
      if (c > 0) {
        const entry = map[s.id]
        entry.cond += c
        entry.att += Math.min(c, r.att?.[s.id] ?? 0)
        entry.pts.push((entry.att / entry.cond) * 100)
      }
    }
  }
  return Object.fromEntries(Object.entries(map).map(([id, v]) => [id, v.pts.slice(-16)]))
}

// Summary per date for calendar heatmap & subject indicator dots
export function daySummary(y, date, today = iso(new Date())) {
  const holSet = holidayDateSet(y)
  const r = (y.records || {})[date]
  const isLogged = loggedOnDate(r, date, today)
  let held = 0
  let att = 0
  const dots = []
  for (const s of y.subjects || []) {
    const c = conducted(y, date, s.id, holSet)
    if (c > 0) {
      held += c
      dots.push(s)
      if (isLogged) att += Math.min(c, r.att?.[s.id] ?? 0)
    }
  }
  const ratio = isLogged && held > 0 ? att / held : null
  return { held, att, ratio, dots: dots.slice(0, 4) }
}

// Consecutive logged active days with full attendance ending at latest logged active day
export function attendanceStreak(y, today = iso(new Date())) {
  const holSet = holidayDateSet(y)
  let streak = 0
  for (const d of days(y)
    .filter((x) => x <= today)
    .reverse()) {
    const r = (y.records || {})[d]
    if (!loggedOnDate(r, d, today)) {
      if (d === today) continue
      const held = (y.subjects || []).reduce((a, s) => a + conducted(y, d, s.id, holSet), 0)
      if (held === 0 || holSet.has(d)) continue
      break
    }
    if (r.status === 'holiday') continue
    const held = (y.subjects || []).reduce((a, s) => a + conducted(y, d, s.id, holSet), 0)
    if (held === 0) continue
    const att = (y.subjects || []).reduce((a, s) => a + Math.min(conducted(y, d, s.id, holSet), r.att?.[s.id] ?? 0), 0)
    if (att === held) streak++
    else break
  }
  return streak
}
