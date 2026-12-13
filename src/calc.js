export const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const parse = (s) => new Date(s + 'T00:00:00')
export const uid = () => Math.random().toString(36).slice(2, 8)
export const days = (y) => {
  const out = []
  for (let d = parse(y.start); d <= parse(y.end); d.setDate(d.getDate() + 1)) out.push(iso(d))
  return out
}
export const holidayOn = (y, date) => (y.holidays || []).find((h) => h.date === date)
export const holidayDateSet = (y) => new Set((y?.holidays || []).map((h) => h.date))
export const logged = (r) => !!r && (r.status === 'holiday' || !!r.att)
export const loggedOnDate = (r, date, today = iso(new Date())) =>
  !!r && (r.status === 'holiday' || (date <= today && !!r.att))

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

// Classes held for a subject on a date: marked holiday = 0, explicit override or saved
// snapshot = snapshotted count (0 if omitted from snapshot), public holiday = 0 unless
// marked as a working day, otherwise the weekly schedule (1 hr = 1 class, 2 hr = 2 classes).
export function conducted(y, date, sid, holSet = null) {
  const r = (y.records || {})[date] || {}
  if (r.status === 'holiday') return 0
  if (r.cond && r.cond[sid] != null) return r.cond[sid]
  if (r.condSnapshot) return 0
  const isHol = holSet ? holSet.has(date) : Boolean(holidayOn(y, date))
  if (isHol && r.status !== 'working') return 0
  return scheduledForDay(y, parse(date).getDay())
    .filter((x) => x.id === sid)
    .reduce((sum, x) => sum + x.hours, 0)
}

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
  return Number.isFinite(v) && v >= 1 && v <= 100 ? v : (Number(y.target) || 75)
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
      { total: sum('total'), cond: sum('cond'), att: sum('att'), remaining: sum('remaining'), unmarked: sum('unmarked') },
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
    tone = cond === 0 ? 'neutral' : need > remaining ? 'bad' : p >= t && unreachable.length === 0 ? (below.length > 0 ? 'warn' : 'good') : 'warn'
    statusText = `Simulated ${p != null && p >= t && unreachable.length === 0 && below.length === 0 ? 'Safe' : 'Below Target'}`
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
    msg = remaining === 0
      ? `Term ended at ${p.toFixed(1)}% — ${need} short of ${t}%.`
      : `Even attending every remaining class leaves you ${need - remaining} short of ${t}%.`
  } else if (!isSim && unreachable.length > 0) {
    const names = unreachable.map((r) => r.name).join(', ')
    msg = `${names} cannot reach ${unreachable.length === 1 ? `${unreachable[0].target}%` : 'its minimum'} anymore${p >= t ? `, even though overall is ${p.toFixed(1)}%` : ''}.`
  } else if (!isSim && below.length > 0) {
    if (p >= t) {
      msg = below.length === 1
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

/** Simulate missing every class on a list of future dates (>= today) and return per-subject & overall impact. */
export function simulateLeavePlan(y, leaveDates = [], today = iso(new Date())) {
  const uniqueDates = [...new Set((leaveDates || []).filter((d) => d && d >= today && d >= y.start && d <= y.end))].sort()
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

function simulateSubjectWithMeta(r, missedClasses) {
  if (!missedClasses) return r
  const sim = simulateSubject(r, { a: 0, m: missedClasses })
  return { ...r, ...sim, missedPlanned: missedClasses }
}

/** Validate a parsed JSON backup payload before restoring user data. */
export function validateBackupPayload(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.years)) {
    throw new Error('Invalid backup file: expected a JSON object with a years array.')
  }
  const years = raw.years.filter(
    (y) => y && typeof y === 'object' && typeof y.id === 'string' && typeof y.name === 'string' && Array.isArray(y.subjects)
  )
  if (raw.years.length > 0 && years.length === 0) {
    throw new Error('Backup contains no valid academic year entries.')
  }
  const activeId = typeof raw.activeId === 'string' && years.some((y) => y.id === raw.activeId)
    ? raw.activeId
    : (years[0]?.id ?? null)
  const prefs = raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : { season: 'auto', tone: 'auto' }
  return { years, activeId, prefs }
}

/** Escape quotes and neutralize spreadsheet formula prefixes for CSV export. */
export function csvCell(value) {
  let str = String(value ?? '')
  if (/^[\t\r ]*[=+\-@]/.test(str) || /^[\t\r]/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

const eqJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function mergeYear(baseY, localY, remoteY) {
  if (!baseY) return localY || remoteY
  const out = { ...remoteY }
  for (const k of ['name', 'start', 'end', 'target', 'subjects', 'schedule', 'holidays']) {
    if (!eqJson(localY[k], baseY[k])) out[k] = localY[k]
  }
  const baseRecs = baseY.records || {}
  const localRecs = localY.records || {}
  const remoteRecs = remoteY.records || {}
  const allDates = new Set([...Object.keys(baseRecs), ...Object.keys(localRecs), ...Object.keys(remoteRecs)])
  const mergedRecs = {}
  for (const d of allDates) {
    const localChanged = !eqJson(localRecs[d], baseRecs[d])
    const val = localChanged ? localRecs[d] : remoteRecs[d]
    if (val !== undefined) mergedRecs[d] = val
  }
  out.records = mergedRecs
  return out
}

/** Three-way merge of user documents so concurrent edits on separate devices combine cleanly. */
export function mergeUserData(base, local, remote) {
  if (!remote) return local
  if (!local) return remote
  const b = base || { years: [], activeId: null, prefs: {} }

  const basePrefs = b.prefs || {}
  const localPrefs = local.prefs || {}
  const remotePrefs = remote.prefs || {}
  const mergedPrefs = { ...remotePrefs }
  for (const k of new Set([...Object.keys(localPrefs), ...Object.keys(remotePrefs)])) {
    if (k === 'reported') {
      mergedPrefs.reported = { ...(remotePrefs.reported || {}), ...(localPrefs.reported || {}) }
    } else if (k === 'shownEvents') {
      const mergedShown = { ...(remotePrefs.shownEvents || {}) }
      for (const [yid, map] of Object.entries(localPrefs.shownEvents || {})) {
        mergedShown[yid] = { ...(mergedShown[yid] || {}), ...(map || {}) }
      }
      mergedPrefs.shownEvents = mergedShown
    } else if (k === 'lastPrompt') {
      mergedPrefs.lastPrompt = [localPrefs.lastPrompt, remotePrefs.lastPrompt].filter(Boolean).sort().pop()
    } else if (!eqJson(localPrefs[k], basePrefs[k])) {
      mergedPrefs[k] = localPrefs[k]
    }
  }

  const byId = (arr) => new Map((arr || []).map((y) => [y.id, y]))
  const baseMap = byId(b.years)
  const localMap = byId(local.years)
  const remoteMap = byId(remote.years)

  const orderedIds = []
  const seen = new Set()
  for (const y of [...(remote.years || []), ...(local.years || [])]) {
    if (!seen.has(y.id)) {
      seen.add(y.id)
      orderedIds.push(y.id)
    }
  }

  const mergedYears = []
  for (const id of orderedIds) {
    const inBase = baseMap.has(id)
    const inLocal = localMap.has(id)
    const inRemote = remoteMap.has(id)
    if (inBase && (!inLocal || !inRemote)) continue
    if (inLocal && inRemote) {
      mergedYears.push(mergeYear(baseMap.get(id), localMap.get(id), remoteMap.get(id)))
    } else if (inLocal) {
      mergedYears.push(localMap.get(id))
    } else if (inRemote) {
      mergedYears.push(remoteMap.get(id))
    }
  }

  const activeChanged = local.activeId !== b.activeId
  const candidateActive = activeChanged ? local.activeId : remote.activeId
  const activeId = mergedYears.some((y) => y.id === candidateActive) ? candidateActive : (mergedYears[0]?.id ?? null)

  return {
    ...remote,
    ...local,
    rev: Math.max(Number(local.rev) || 0, Number(remote.rev) || 0),
    activeId,
    prefs: mergedPrefs,
    years: mergedYears,
  }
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
  for (const d of days(y).filter((x) => x <= today).reverse()) {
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
