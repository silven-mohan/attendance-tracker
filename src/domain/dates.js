// SPDX-License-Identifier: MIT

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
export const scheduleHours = (entry) =>
  typeof entry === 'string' ? 1 : Math.max(1, Math.round(Number(entry?.hours) || 1))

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
