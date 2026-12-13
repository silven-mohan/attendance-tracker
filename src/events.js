import {
  attendanceStreak,
  conducted,
  days,
  holidayDateSet,
  iso,
  loggedOnDate,
  parse,
  stats,
  unmarkedDays,
} from './calc'

export const STREAK_MILESTONES = [5, 10, 25, 50]

function addDaysIso(dateStr, delta) {
  const d = parse(dateStr)
  d.setDate(d.getDate() + delta)
  return iso(d)
}

function mondayOfWeek(dateStr) {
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

function isPerfectWeek(y, weekStart, today) {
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

/**
 * Pure event engine comparing attendance state before and after a save.
 * Returns { events, shownKeys, celebration }:
 * - Ensures each event key fires once (via shownMap).
 * - Suppresses target_reached when first_class fires on a 100% first log.
 * - Shows at most one celebration per save.
 * - Collapses bulk backfills into a single summary event.
 */
export function evaluateSaveEvents({
  prevYear,
  nextYear,
  savedDate,
  today = iso(new Date()),
  shownMap = {},
  isBulkBackfill = false,
}) {
  if (!nextYear) return { events: [], shownKeys: [], celebration: null }

  const prevSt = prevYear ? stats(prevYear, today) : null
  const nextSt = stats(nextYear, today)
  const shown = shownMap || {}
  const events = []
  const shownKeys = []

  const pushUnique = (ev) => {
    if (shown[ev.key]) return false
    shownKeys.push(ev.key)
    events.push(ev)
    return true
  }

  // Detect multi-day bulk backfill or explicit rapid-backfill flag
  const prevLoggedCount = Object.entries(prevYear?.records || {}).filter(([d, r]) => loggedOnDate(r, d, today)).length
  const nextLoggedCount = Object.entries(nextYear?.records || {}).filter(([d, r]) => loggedOnDate(r, d, today)).length
  const newlyLoggedDelta = nextLoggedCount - prevLoggedCount

  if (isBulkBackfill || newlyLoggedDelta >= 2) {
    const key = `backfill-${today}-${nextLoggedCount}`
    pushUnique({
      key,
      type: 'backfill_summary',
      severity: 'info',
      icon: '✓',
      title: 'Backfill summary',
      body: `Updated logs — overall attendance is ${nextSt.all.pct != null ? `${nextSt.all.pct.toFixed(1)}%` : 'awaiting classes'} (${nextSt.all.att}/${nextSt.all.cond}).`,
    })
    return { events, shownKeys, celebration: null }
  }

  // 1. Celebrations (pick at most one per save)
  const candidateCelebrations = []

  const firstClassTriggered = (prevSt?.all.att ?? 0) === 0 && nextSt.all.att > 0 && !shown['first-class']
  if (firstClassTriggered) {
    candidateCelebrations.push({
      key: 'first-class',
      type: 'first_class',
      celebrate: 'confetti',
      severity: 'good',
      icon: '🎉',
      title: 'First class attended!',
      body: `Welcome to ${nextYear.name}. Your live percentage and missable class buffer are now active.`,
    })
  }

  // Target reached (never fire on top of first-class or when previous pct was null)
  if (!firstClassTriggered) {
    for (const s of nextSt.rows) {
      const prevS = prevSt?.rows.find((r) => r.id === s.id)
      if (prevS?.pct != null && prevS.pct < s.target && s.pct != null && s.pct >= s.target) {
        const key = `target-reached-${s.id}`
        if (!shown[key]) {
          candidateCelebrations.push({
            key,
            type: 'target_reached',
            celebrate: 'confetti',
            severity: 'good',
            icon: '✓',
            title: `${s.name} reached ${s.target}%!`,
            body: `${s.name} crossed its ${s.target}% minimum and is now at ${s.pct.toFixed(1)}%.`,
          })
        }
      }
    }
    if (
      prevSt?.all.pct != null &&
      prevSt.all.pct < nextSt.all.target &&
      nextSt.all.pct != null &&
      nextSt.all.pct >= nextSt.all.target &&
      !shown['target-reached-overall']
    ) {
      candidateCelebrations.push({
        key: 'target-reached-overall',
        type: 'target_reached',
        celebrate: 'confetti',
        severity: 'good',
        icon: '✓',
        title: `Overall target (${nextSt.all.target}%) reached!`,
        body: `Overall attendance is now ${nextSt.all.pct.toFixed(1)}%.`,
      })
    }
  }

  // Streak milestone (5, 10, 25, 50)
  const prevStreak = prevYear ? attendanceStreak(prevYear, today) : 0
  const nextStreak = attendanceStreak(nextYear, today)
  const crossedMilestone = [...STREAK_MILESTONES].reverse().find((m) => nextStreak >= m && prevStreak < m && !shown[`streak-${m}`])
  if (crossedMilestone) {
    candidateCelebrations.push({
      key: `streak-${crossedMilestone}`,
      type: 'streak_milestone',
      celebrate: 'badge',
      severity: 'good',
      icon: '🔥',
      title: `${crossedMilestone}-day streak!`,
      body: `Full attendance for ${crossedMilestone} active days in a row.`,
    })
  }

  // Perfect week
  if (savedDate) {
    const wk = mondayOfWeek(savedDate)
    const prevWk = prevYear ? isPerfectWeek(prevYear, wk, today) : { perfect: false }
    const nextWk = isPerfectWeek(nextYear, wk, today)
    const wkKey = `perfect-week-${wk}`
    if (nextWk.perfect && !prevWk.perfect && !shown[wkKey]) {
      candidateCelebrations.push({
        key: wkKey,
        type: 'perfect_week',
        celebrate: 'toast',
        severity: 'good',
        icon: '★',
        title: 'Perfect week!',
        body: `Attended all ${nextWk.att} of ${nextWk.cond} classes in the week of ${wk}.`,
      })
    }
  }

  let chosenCelebration = null
  if (candidateCelebrations.length > 0) {
    chosenCelebration = candidateCelebrations[0]
    pushUnique(chosenCelebration)
  }

  // 2. Warnings & recovery plans per subject
  for (const s of nextSt.rows) {
    if (s.cond === 0) continue
    const prevS = prevSt?.rows.find((r) => r.id === s.id)

    // Unreachable
    if (s.need > s.remaining && (!prevS || prevS.need <= prevS.remaining)) {
      const bestPct = s.cond + s.remaining > 0 ? ((s.att + s.remaining) / (s.cond + s.remaining)) * 100 : 0
      pushUnique({
        key: `unreachable-${s.id}`,
        type: 'unreachable',
        severity: 'info',
        icon: 'ℹ',
        title: `${s.name} target out of reach`,
        body: `Best possible finish for ${s.name} is ${bestPct.toFixed(1)}% (minimum is ${s.target}%).`,
      })
      continue
    }

    // Below target + recovery plan
    if (s.pct < s.target && s.need <= s.remaining) {
      const droppedBelow = !prevS || prevS.pct == null || prevS.pct >= s.target
      if (droppedBelow) {
        pushUnique({
          key: `below-${s.id}`,
          type: 'below_target',
          severity: 'bad',
          icon: '✕',
          title: `${s.name} dropped below ${s.target}%`,
          body: `${s.name} is at ${s.pct.toFixed(1)}% — ${s.need} consecutive ${s.need === 1 ? 'class' : 'classes'} needed.`,
        })
      }
      const plan = computeRecoveryPlan(nextYear, s, today)
      if (plan) {
        pushUnique({
          key: `recovery-${s.id}-${plan.need}`,
          type: 'recovery_plan',
          severity: 'info',
          icon: '→',
          title: `Recovery plan: ${s.name}`,
          body: `Attend the next ${plan.need} ${s.name} ${plan.need === 1 ? 'class' : 'classes'} (expected by ${plan.expectedDate}).`,
        })
      }
      continue
    }

    // Low buffer (2 or fewer classes can be missed)
    if (s.pct >= s.target && s.remaining > 0 && s.spare >= 0 && s.spare <= 2) {
      const enteredLowBuffer = !prevS || prevS.spare > 2 || prevS.cond === 0
      if (enteredLowBuffer) {
        pushUnique({
          key: `low-buffer-${s.id}`,
          type: 'low_buffer',
          severity: 'warn',
          icon: '!',
          title: `Low buffer: ${s.name}`,
          body: s.spare === 0
            ? `0 classes can be missed in ${s.name} without falling below ${s.target}%.`
            : `${s.spare} or fewer classes can be missed in ${s.name} (${s.spare} left).`,
        })
      }
    }
  }

  return { events, shownKeys, celebration: chosenCelebration }
}

/** Evaluate evening tomorrow-tip and unmarked-days checks once per day/condition. */
export function evaluateDailyChecks({ year, today = iso(new Date()), nowHour = new Date().getHours(), shownMap = {} }) {
  if (!year) return { events: [], shownKeys: [] }
  const shown = shownMap || {}
  const events = []
  const shownKeys = []

  const pushUnique = (ev) => {
    if (shown[ev.key]) return
    shownKeys.push(ev.key)
    events.push(ev)
  }

  const st = stats(year, today)

  // Tomorrow tip (evening >= 18:00 before scheduled classes)
  const tomorrow = addDaysIso(today, 1)
  if (nowHour >= 18 && tomorrow >= year.start && tomorrow <= year.end) {
    const holSet = holidayDateSet(year)
    const tomorrowRec = (year.records || {})[tomorrow]
    if (tomorrowRec?.status !== 'holiday') {
      const risky = []
      let totalTomorrow = 0
      for (const s of st.rows) {
        const c = conducted(year, tomorrow, s.id, holSet)
        if (c > 0) {
          totalTomorrow += c
          if ((s.pct != null && s.pct < s.target) || (s.cond > 0 && s.spare - c < 0) || (s.cond > 0 && s.spare <= 2)) {
            risky.push({ name: s.name, spare: s.spare, classes: c })
          }
        }
      }
      if (totalTomorrow > 0 && risky.length > 0) {
        pushUnique({
          key: `tomorrow-tip-${tomorrow}`,
          type: 'tomorrow_tip',
          severity: 'warn',
          icon: '!',
          title: 'Tomorrow tip',
          body: `Risky to skip tomorrow: ${risky.map((r) => `${r.name} (${r.spare <= 0 ? 'must attend' : `${r.spare} spare`})`).join(', ')}.`,
          actionDate: tomorrow,
        })
      }
    }
  }

  // Unmarked past days reminder linking to first unmarked day
  const unmarked = unmarkedDays(year, today)
  if (unmarked.length > 0) {
    pushUnique({
      key: `unmarked-${today}`,
      type: 'unmarked_days',
      severity: 'warn',
      icon: '!',
      title: `${unmarked.length} unmarked ${unmarked.length === 1 ? 'day' : 'days'}`,
      body: `Past class days are unlogged. Start with ${unmarked[0]} to keep percentages accurate.`,
      actionDate: unmarked[0],
    })
  }

  return { events, shownKeys }
}
