// SPDX-License-Identifier: MIT

import { COLORS, iso, parse, scheduledForDay, snapshotRecord } from './calc.js'

export const DEMO_SUBJECTS = [
  { id: 'cs401', name: 'Database Management Systems', code: 'CS401', type: 'Theory', color: COLORS[0] },
  { id: 'cs402', name: 'Operating Systems', code: 'CS402', type: 'Theory', color: COLORS[1] },
  { id: 'cs403', name: 'Computer Networks', code: 'CS403', type: 'Theory', color: COLORS[2] },
  { id: 'cs404', name: 'Design and Analysis of Algorithms', code: 'CS404', type: 'Theory', color: COLORS[5] },
  { id: 'cs405', name: 'Software Engineering', code: 'CS405', type: 'Theory', color: COLORS[4] },
  { id: 'csl406', name: 'DBMS Laboratory', code: 'CSL406', type: 'Laboratory', color: COLORS[3], minPct: 80 },
  {
    id: 'csl407',
    name: 'Operating Systems Laboratory',
    code: 'CSL407',
    type: 'Laboratory',
    color: COLORS[7],
    minPct: 80,
  },
]

// Mon (1) .. Fri (5), Sat/Sun off
const DEMO_SCHEDULE = {
  1: [
    { id: 'cs401', hours: 1 },
    { id: 'cs402', hours: 1 },
    { id: 'cs404', hours: 1 },
    { id: 'csl406', hours: 2 },
  ],
  2: [
    { id: 'cs403', hours: 1 },
    { id: 'cs405', hours: 1 },
    { id: 'cs401', hours: 1 },
    { id: 'csl407', hours: 2 },
  ],
  3: [
    { id: 'cs402', hours: 1 },
    { id: 'cs403', hours: 1 },
    { id: 'cs404', hours: 2 },
  ],
  4: [
    { id: 'cs401', hours: 1 },
    { id: 'cs405', hours: 2 },
    { id: 'cs402', hours: 1 },
  ],
  5: [
    { id: 'cs403', hours: 1 },
    { id: 'cs404', hours: 1 },
    { id: 'cs405', hours: 1 },
  ],
}

function shiftDays(dateStr, delta) {
  const d = parse(dateStr)
  d.setDate(d.getDate() + delta)
  return iso(d)
}

/**
 * Deterministic B.Tech Computer Science & Engineering sample workspace.
 * Anchored around `today` so Overview, Today check-in, Recovery Planner,
 * Log calendar, and Reports always display realistic, varied academic states.
 */
export function buildSampleWorkspace(today = iso(new Date())) {
  const start = shiftDays(today, -42)
  const end = shiftDays(today, 70)

  const midHoliday1 = shiftDays(today, -18)
  const midHoliday2 = shiftDays(today, 14)
  const holidays = [
    { date: midHoliday1, name: 'Mid-Semester Symposium' },
    { date: midHoliday2, name: 'Institutional Foundation Day' },
  ]
  const holSet = new Set(holidays.map((h) => h.date))

  const year = {
    id: 'demo-btech-cse-sem4',
    name: 'B.Tech CSE · Semester 4 (Demo)',
    start,
    end,
    target: 75,
    subjects: DEMO_SUBJECTS.map((s) => ({ ...s })),
    schedule: structuredClone(DEMO_SCHEDULE),
    holidays,
    records: {},
  }

  // Deterministic attendance profiles per subject so every status state appears:
  // cs401 (~88% safe), cs402 (~83% safe), cs403 (~76% tight buffer),
  // cs404 (below target -> triggers recovery plan), cs405 (~90% safe),
  // csl406 (~100% lab), csl407 (below 80% lab target -> triggers recovery plan)
  const attendPattern = {
    cs401: (idx) => (idx % 8 === 3 ? 0 : 1),
    cs402: (idx) => (idx % 6 === 2 ? 0 : 1),
    cs403: (idx) => (idx % 4 === 1 ? 0 : 1),
    cs404: (idx) => (idx % 3 === 0 ? 0 : 1),
    cs405: (idx) => (idx % 9 === 4 ? 0 : 1),
    csl406: () => 1,
    csl407: (idx) => (idx % 4 === 2 ? 0 : 1),
  }

  let dayCursor = start
  let dayIdx = 0
  const pastScheduledDates = []
  while (dayCursor < today) {
    const dow = parse(dayCursor).getDay()
    const sched = scheduledForDay(year, dow)
    if (sched.length > 0 && !holSet.has(dayCursor)) {
      pastScheduledDates.push(dayCursor)
    }
    dayCursor = shiftDays(dayCursor, 1)
  }

  // Leave the most recent past scheduled weekday unmarked to demonstrate unmarked-day guidance
  const leaveUnmarked = pastScheduledDates.length > 3 ? pastScheduledDates[pastScheduledDates.length - 1] : null

  for (const d of pastScheduledDates) {
    if (d === leaveUnmarked) continue
    const dow = parse(d).getDay()
    const sched = scheduledForDay(year, dow)
    const cond = {}
    const att = {}
    for (const entry of sched) {
      cond[entry.id] = (cond[entry.id] || 0) + entry.hours
      const rateFn = attendPattern[entry.id] || (() => 1)
      const present = rateFn(dayIdx) === 1
      att[entry.id] = present ? cond[entry.id] : 0
    }
    year.records[d] = snapshotRecord(year, d, { status: 'normal', cond, att }, today)
    dayIdx++
  }

  return {
    years: [year],
    activeId: year.id,
    prefs: {
      season: 'auto',
      tone: 'auto',
      muteCelebrations: false,
      notifications: [
        {
          id: 'demo-notif-1',
          type: 'recovery_plan',
          severity: 'warn',
          icon: '→',
          title: 'Sample workspace active',
          body: 'Explore CS401–CSL407 stats, simulator, leave planner, and reports without affecting your real data.',
          actionDate: leaveUnmarked,
          ts: Date.now() - 3600 * 1000,
          read: false,
        },
      ],
    },
    rev: 1,
  }
}
