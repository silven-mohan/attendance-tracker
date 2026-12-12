export const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const parse = (s) => new Date(s + 'T00:00:00')
export const uid = () => Math.random().toString(36).slice(2, 8)
export const days = (y) => {
  const out = []
  for (let d = parse(y.start); d <= parse(y.end); d.setDate(d.getDate() + 1)) out.push(iso(d))
  return out
}
export const holidayOn = (y, date) => y.holidays.find((h) => h.date === date)
export const logged = (r) => !!r && (r.status === 'holiday' || !!r.att)

// Schedule entries support both legacy string IDs ('abc') and { id, hours } objects.
export const scheduleSid = (entry) => (typeof entry === 'string' ? entry : entry?.id)
export const scheduleHours = (entry) => (typeof entry === 'string' ? 1 : Math.max(1, Math.round(Number(entry?.hours) || 1)))

export function scheduledForDay(y, dow) {
  return (y.schedule?.[dow] || [])
    .map((entry) => ({ id: scheduleSid(entry), hours: scheduleHours(entry) }))
    .filter((entry) => entry.id)
}

export function dayScheduledClasses(y, date) {
  const validIds = new Set((y.subjects || []).map((s) => s.id))
  return scheduledForDay(y, parse(date).getDay())
    .filter((entry) => validIds.has(entry.id))
    .reduce((sum, entry) => sum + entry.hours, 0)
}

export const isUnscheduledHoliday = (y, date) => dayScheduledClasses(y, date) === 0

// Classes held for a subject on a date: marked holiday = 0, public holiday = 0 unless
// marked as a working day, otherwise the weekly schedule (1 hr = 1 class, 2 hr = 2 classes)
// or a manual override. Days with no subjects added yield 0 (treated as holidays).
export function conducted(y, date, sid) {
  const r = y.records[date] || {}
  if (r.status === 'holiday') return 0
  if (r.cond && r.cond[sid] != null) return r.cond[sid]
  if (holidayOn(y, date) && r.status !== 'working') return 0
  return scheduledForDay(y, parse(date).getDay())
    .filter((x) => x.id === sid)
    .reduce((sum, x) => sum + x.hours, 0)
}

export function tally(y, pred = () => true) {
  const rows = y.subjects.map((s) => ({ ...s, total: 0, cond: 0, att: 0 }))
  for (const d of days(y)) {
    const r = y.records[d]
    const ok = logged(r) && pred(d)
    rows.forEach((s) => {
      const c = conducted(y, d, s.id)
      s.total += c
      if (ok) { s.cond += c; s.att += Math.min(c, r.att?.[s.id] ?? 0) }
    })
  }
  return rows
}

export const subjectTarget = (y, s) => {
  const v = Number(s?.minPct)
  return Number.isFinite(v) && v >= 1 && v <= 100 ? v : (y.target || 75)
}

export function stats(y) {
  const t = y.target || 75
  const fin = (s, targetPct) => {
    const remaining = s.total - s.cond
    const need = Math.max(0, Math.ceil((targetPct * s.total) / 100) - s.att)
    return { ...s, target: targetPct, remaining, pct: s.cond ? (s.att / s.cond) * 100 : null, need, spare: remaining - need }
  }
  const rows = tally(y).map((s) => fin(s, subjectTarget(y, s)))
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
  return { rows, all: fin({ total: sum('total'), cond: sum('cond'), att: sum('att') }, t) }
}

// Per-subject cumulative attendance % timeline for sparklines
export function subjectSparklines(y) {
  const map = Object.fromEntries(y.subjects.map((s) => [s.id, { cond: 0, att: 0, pts: [] }]))
  for (const d of days(y)) {
    const r = y.records[d]
    if (!logged(r) || r?.status === 'holiday') continue
    for (const s of y.subjects) {
      const c = conducted(y, d, s.id)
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
export function daySummary(y, date) {
  const r = y.records[date]
  let held = 0
  let att = 0
  const dots = []
  for (const s of y.subjects) {
    const c = conducted(y, date, s.id)
    if (c > 0) {
      held += c
      dots.push(s)
      if (logged(r)) att += Math.min(c, r.att?.[s.id] ?? 0)
    }
  }
  const ratio = logged(r) && held > 0 ? att / held : null
  return { held, att, ratio, dots: dots.slice(0, 4) }
}

// Consecutive logged active days with full attendance ending at latest logged active day
export function attendanceStreak(y) {
  const today = iso(new Date())
  let streak = 0
  for (const d of days(y).filter((x) => x <= today).reverse()) {
    const r = y.records[d]
    if (!logged(r)) {
      if (d === today) continue
      const held = y.subjects.reduce((a, s) => a + conducted(y, d, s.id), 0)
      if (held === 0 || holidayOn(y, d)) continue
      break
    }
    if (r.status === 'holiday') continue
    const held = y.subjects.reduce((a, s) => a + conducted(y, d, s.id), 0)
    if (held === 0) continue
    const att = y.subjects.reduce((a, s) => a + Math.min(conducted(y, d, s.id), r.att?.[s.id] ?? 0), 0)
    if (att === held) streak++
    else break
  }
  return streak
}

export const seasonFor = (d) => {
  const m = d.getMonth() + 1 // India: Mar-May summer, Jun-Sep monsoon, Oct-Nov autumn, Dec-Feb winter
  return m >= 3 && m <= 5 ? 'summer' : m >= 6 && m <= 9 ? 'monsoon' : m >= 10 && m <= 11 ? 'autumn' : 'winter'
}

export const timeOfDay = (d = new Date()) => {
  const h = d.getHours()
  if (h >= 5 && h < 8) return 'dawn'
  if (h >= 8 && h < 17) return 'day'
  if (h >= 17 && h < 20) return 'dusk'
  return 'night'
}

export const SEASONS = ['summer', 'monsoon', 'autumn', 'winter']
export const COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc', '#ffa94d', '#38d9a9', '#f783ac']

export const SEASON_COLORS = {
  winter: ['#7dd3fc', '#a7f3d0', '#c4b5fd', '#fda4af', '#fde047', '#67e8f9', '#f9a8d4', '#93c5fd'],
  summer: ['#c2410c', '#0369a1', '#15803d', '#7e22ce', '#be123c', '#0f766e', '#b45309', '#1d4ed8'],
  monsoon: ['#56ccf2', '#4ade80', '#fbbf24', '#fb7185', '#a78bfa', '#2dd4bf', '#f472b6', '#60a5fa'],
  autumn: ['#fbbf24', '#a3e635', '#fb7185', '#fdba74', '#38bdf8', '#facc15', '#c084fc', '#34d399'],
}

export const subjectColor = (s, idx, season, tone) => {
  if (tone === 'light' && season !== 'summer') {
    return SEASON_COLORS.summer[idx % SEASON_COLORS.summer.length]
  }
  if (tone === 'dark' && season === 'summer') {
    return SEASON_COLORS.autumn[idx % SEASON_COLORS.autumn.length]
  }
  const palette = SEASON_COLORS[season] || COLORS
  const defIdx = COLORS.indexOf(s.color)
  return palette[(defIdx >= 0 ? defIdx : idx) % palette.length]
}
