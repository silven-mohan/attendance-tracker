// SPDX-License-Identifier: MIT

import { conducted, days, holidayDateSet, iso, loggedOnDate, parse } from './dates.js'

export function addDaysIso(dateStr, delta) {
  const d = parse(dateStr)
  d.setDate(d.getDate() + delta)
  return iso(d)
}

export function mondayOfWeek(dateStr) {
  const d = parse(dateStr)
  const day = d.getDay() // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return iso(d)
}

/** Compute expected recovery date for a subject below its minimum target. */
export function computeRecoveryPlan(y, subjectRow, today = iso(new Date())) {
  if (!subjectRow || subjectRow.need <= 0 || subjectRow.need > subjectRow.remaining) return null
  const holSet = holidayDateSet(y)
  let acc = 0
  for (const d of days(y)) {
    if (d < today) continue
    const r = (y.records || {})[d]
    if (loggedOnDate(r, d, today)) continue
    const c = conducted(y, d, subjectRow.id, holSet)
    if (c > 0) {
      acc += c
      if (acc >= subjectRow.need) {
        return { need: subjectRow.need, expectedDate: d }
      }
    }
  }
  return null
}

export function isPerfectWeek(y, weekStart, today) {
  if (!y?.start || !y?.end) return { perfect: false, cond: 0, att: 0 }
  const holSet = holidayDateSet(y)
  let cond = 0
  let att = 0
  let loggedDays = 0
  let hasUnloggedPastOrToday = false
  for (let i = 0; i < 7; i++) {
    const d = addDaysIso(weekStart, i)
    if (d < y.start || d > y.end || d > today) continue
    const r = (y.records || {})[d]
    if (loggedOnDate(r, d, today)) {
      if (r.status === 'holiday') continue
      let dayHeld = 0
      for (const s of y.subjects || []) {
        const c = conducted(y, d, s.id, holSet)
        if (c > 0) {
          dayHeld += c
          cond += c
          att += Math.min(c, r.att?.[s.id] ?? 0)
        }
      }
      if (dayHeld > 0) loggedDays++
    } else {
      const held = (y.subjects || []).reduce((sum, s) => sum + conducted(y, d, s.id, holSet), 0)
      if (held > 0) hasUnloggedPastOrToday = true
    }
  }
  return {
    perfect: !hasUnloggedPastOrToday && loggedDays >= 2 && cond > 0 && att === cond,
    cond,
    att,
  }
}
