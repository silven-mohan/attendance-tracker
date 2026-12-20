// SPDX-License-Identifier: MIT

import { days, holidayDateSet, iso, loggedOnDate, parse, scheduledForDay } from './dates.js'

function isHolidayDay(y, d, r, holSet) {
  if (r?.status === 'holiday') return true
  const isHol = holSet.has(d)
  return isHol && r?.status !== 'working'
}

export function baseScheduledHoursForSubject(y, d, sid) {
  const valid = new Set((y?.subjects || []).map((s) => s.id))
  if (!valid.has(sid)) return 0
  return scheduledForDay(y, parse(d).getDay())
    .filter((x) => x.id === sid)
    .reduce((sum, x) => sum + x.hours, 0)
}

/**
 * Summarize scheduled and currently-logged classes per subject over [fromDate, toDate].
 * Used by the Log "Enter % for classes" tool to preview held classes and current %.
 */
export function summarizeClassSubjects(y, fromDate, toDate, today = iso(new Date()), skipLogged = false) {
  if (!y || !fromDate || !toDate || fromDate > toDate) {
    return { activeDays: 0, subjects: [] }
  }
  const holSet = holidayDateSet(y)
  const inRangeDays = days(y).filter((d) => d >= fromDate && d <= toDate && d <= today)
  let activeDays = 0

  const bySid = Object.fromEntries(
    (y.subjects || []).map((s) => [
      s.id,
      {
        id: s.id,
        name: s.name,
        code: s.code || '',
        type: s.type || '',
        scheduledHeld: 0,
        currentHeld: 0,
        currentAtt: 0,
      },
    ])
  )

  for (const d of inRangeDays) {
    const r = (y.records || {})[d]
    if (isHolidayDay(y, d, r, holSet)) continue
    const isLogged = loggedOnDate(r, d, today)
    if (skipLogged && isLogged) continue

    let dayTotalHeld = 0
    for (const s of y.subjects || []) {
      const entry = bySid[s.id]
      const schedH = r?.cond && r.cond[s.id] != null ? r.cond[s.id] : baseScheduledHoursForSubject(y, d, s.id)
      dayTotalHeld += schedH
      entry.scheduledHeld += schedH
      if (isLogged && r.status !== 'holiday') {
        entry.currentHeld += schedH
        entry.currentAtt += Math.min(schedH, r.att?.[s.id] ?? 0)
      }
    }
    if (dayTotalHeld > 0 || r?.status === 'working') {
      activeDays++
    }
  }

  const subjects = (y.subjects || []).map((s) => {
    const item = bySid[s.id]
    return {
      ...item,
      currentPct: item.currentHeld > 0 ? (item.currentAtt / item.currentHeld) * 100 : null,
    }
  })

  return { activeDays, subjects }
}

/**
 * Apply manual attendance percentages (and optional held counts) across [fromDate, toDate]
 * into day-level class records so totals, sparklines, monthly reports, and calendar dots stay exact.
 */
export function applyClassPercentages(
  y,
  { fromDate, toDate, entries = {}, skipLogged = false, today = iso(new Date()) }
) {
  if (!y || !fromDate || !toDate || fromDate > toDate) {
    throw new Error('Select a valid date range.')
  }
  const holSet = holidayDateSet(y)
  const clampedEnd = toDate > today ? today : toDate
  const inRangeDays = days(y).filter((d) => d >= fromDate && d <= clampedEnd)
  const eligibleDates = inRangeDays.filter((d) => {
    const r = (y.records || {})[d]
    if (isHolidayDay(y, d, r, holSet)) return false
    if (skipLogged && loggedOnDate(r, d, today)) return false
    return true
  })

  const requested = (y.subjects || [])
    .map((s) => {
      const cfg = entries[s.id]
      if (!cfg || cfg.pct === '' || cfg.pct == null) return null
      const pctNum = Number(cfg.pct)
      if (!Number.isFinite(pctNum) || pctNum < 0 || pctNum > 100) return null
      return { sid: s.id, name: s.name, pct: pctNum, heldOverride: cfg.held }
    })
    .filter(Boolean)

  if (requested.length === 0) {
    throw new Error('Enter at least one subject percentage between 0 and 100.')
  }
  if (eligibleDates.length === 0) {
    throw new Error('No active (non-holiday) class days in this range to update.')
  }

  const nextRecords = { ...(y.records || {}) }
  const touchedDates = new Set()
  const applied = []

  // Prepare per-day held counts for each requested subject before distributing attended hours.
  for (const item of requested) {
    const { sid, pct, heldOverride } = item
    const dayHeld = {}
    let schedSum = 0

    for (const d of eligibleDates) {
      const r = nextRecords[d]
      const h = r?.cond && r.cond[sid] != null ? r.cond[sid] : baseScheduledHoursForSubject(y, d, sid)
      if (h > 0 || (r?.cond && r.cond[sid] != null)) {
        dayHeld[d] = h
        schedSum += h
      }
    }

    const targetHeld =
      heldOverride !== '' && heldOverride != null && Number.isFinite(Number(heldOverride))
        ? Math.max(0, Math.round(Number(heldOverride)))
        : schedSum

    if (targetHeld === 0) {
      for (const d of Object.keys(dayHeld)) dayHeld[d] = 0
    } else if (targetHeld < schedSum) {
      let diff = schedSum - targetHeld
      const revDates = Object.keys(dayHeld).reverse()
      while (diff > 0) {
        let reduced = false
        for (const d of revDates) {
          if (diff <= 0) break
          if (dayHeld[d] > 0) {
            dayHeld[d] -= 1
            diff -= 1
            reduced = true
          }
        }
        if (!reduced) break
      }
    } else if (targetHeld > schedSum) {
      const extra = targetHeld - schedSum
      const schedKeys = Object.keys(dayHeld)
      const anchorDate =
        schedKeys.length > 0 ? schedKeys[schedKeys.length - 1] : eligibleDates[eligibleDates.length - 1]
      dayHeld[anchorDate] = (dayHeld[anchorDate] || 0) + extra
    }

    const targetAtt = targetHeld > 0 ? Math.min(targetHeld, Math.max(0, Math.round((pct / 100) * targetHeld))) : 0
    let idx = 0
    for (const d of eligibleDates) {
      if (!(d in dayHeld)) continue
      const h = dayHeld[d]
      let attToday = 0
      if (h > 0 && targetHeld > 0) {
        const startCum = Math.round((idx * targetAtt) / targetHeld)
        const endCum = Math.round(((idx + h) * targetAtt) / targetHeld)
        attToday = endCum - startCum
        idx += h
      }

      const prev = nextRecords[d]
      const status = prev?.status || (holSet.has(d) ? 'working' : 'normal')
      const nextCond = { ...(prev?.cond || {}), [sid]: h }
      const nextAtt = { ...(prev?.att || {}), [sid]: attToday }
      nextRecords[d] = {
        ...prev,
        status,
        cond: nextCond,
        att: nextAtt,
        condSnapshot: true,
      }
      touchedDates.add(d)
    }

    applied.push({
      id: sid,
      name: item.name,
      held: targetHeld,
      att: targetAtt,
      pct: targetHeld > 0 ? (targetAtt / targetHeld) * 100 : null,
    })
  }

  return {
    records: nextRecords,
    daysUpdated: touchedDates.size,
    applied,
  }
}
