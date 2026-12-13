// SPDX-License-Identifier: MIT

import { iso, parse } from './calc.js'

function unfoldIcs(raw) {
  return String(raw || '')
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .replace(/\r\n/g, '\n')
}

function unescapeIcsText(s) {
  return String(s || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim()
}

function parseIcsDate(val) {
  const m = String(val || '')
    .trim()
    .match(/^(\d{4})(\d{2})(\d{2})(T(\d{2})(\d{2})(\d{2})Z?)?/)
  if (!m) return null
  const isoStr = `${m[1]}-${m[2]}-${m[3]}`
  const isAllDay = !m[4]
  return { isoStr, isAllDay }
}

/**
 * Parse VEVENT entries from an .ics calendar string into [{ date, name }] holiday entries
 * filtered to [startDate, endDate] when bounds are provided.
 */
export function parseIcsEvents(icsText, startDate = '', endDate = '') {
  const unfolded = unfoldIcs(icsText)
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1)
  const out = []
  const seen = new Set()

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] || ''
    const lines = body.split('\n')
    let summary = 'Holiday'
    let dtStart = null
    let dtEnd = null

    for (const line of lines) {
      const idx = line.indexOf(':')
      if (idx < 0) continue
      const key = line.slice(0, idx).split(';')[0].toUpperCase().trim()
      const val = line.slice(idx + 1).trim()
      if (key === 'SUMMARY') summary = unescapeIcsText(val) || 'Holiday'
      else if (key === 'DTSTART') dtStart = parseIcsDate(val)
      else if (key === 'DTEND') dtEnd = parseIcsDate(val)
    }

    if (!dtStart) continue
    const startIso = dtStart.isoStr
    let endIso = dtEnd ? dtEnd.isoStr : startIso
    if (dtEnd && dtEnd.isAllDay && endIso > startIso) {
      const prev = parse(endIso)
      prev.setDate(prev.getDate() - 1)
      endIso = iso(prev)
    }
    if (endIso < startIso) endIso = startIso

    // Cap single-event span to 60 days so malformed recurrences cannot explode
    let cur = parse(startIso)
    const endDt = parse(endIso)
    let guard = 0
    while (cur <= endDt && guard < 60) {
      const dStr = iso(cur)
      const inRange = (!startDate || dStr >= startDate) && (!endDate || dStr <= endDate)
      const dedupeKey = `${dStr}::${summary.toLowerCase()}`
      if (inRange && !seen.has(dedupeKey)) {
        seen.add(dedupeKey)
        out.push({ date: dStr, name: summary.slice(0, 80) })
      }
      cur.setDate(cur.getDate() + 1)
      guard++
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date))
}
