// SPDX-License-Identifier: MIT

import { uid, scheduleSid, scheduleHours } from './calc.js'

export const SHARE_SCHEMA_VERSION = 1

const SHARE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const SHARE_ID_RE = /^[A-Za-z0-9_-]{16,64}$/

/** Generate a cryptographically random URL-safe share ID (>= 16 chars). */
export function generateShareId(length = 22) {
  const len = Math.max(16, length)
  const bytes = new Uint8Array(len)
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    throw new Error('Secure random generator unavailable')
  }
  let out = ''
  for (let i = 0; i < len; i++) {
    out += SHARE_ALPHABET[bytes[i] % SHARE_ALPHABET.length]
  }
  return out
}

export function isValidShareId(id) {
  return typeof id === 'string' && SHARE_ID_RE.test(id)
}

/** Extract share route info from a URL pathname like /s/{shareId}. */
export function extractShareRoute(pathname = '') {
  const match = String(pathname || '').match(/^\/s\/([^/?#]+)\/?$/)
  if (!match) return null
  const id = decodeURIComponent(match[1])
  return { id, valid: isValidShareId(id) }
}

/** Build a sanitized structure-only snapshot; never includes records, email, displayName, or prefs. */
export function buildShareSnapshot(year) {
  const rawTarget = Number(year?.target)
  const target = Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 100 ? Math.round(rawTarget) : 75

  const subjects = (year?.subjects || []).map((s) => {
    const out = {
      id: String(s.id),
      name: String(s.name || '')
        .trim()
        .slice(0, 80),
      color: String(s.color || '#ff6b6b'),
    }
    if (s.code) out.code = String(s.code).trim().slice(0, 24)
    if (s.type) out.type = String(s.type).trim().slice(0, 24)
    const min = Number(s.minPct)
    if (Number.isFinite(min) && min >= 1 && min <= 100) out.minPct = Math.round(min)
    return out
  })

  const validIds = new Set(subjects.map((s) => s.id))
  const schedule = {}
  for (let dow = 0; dow <= 6; dow++) {
    const entries = (year?.schedule?.[dow] || [])
      .map((entry) => ({ id: String(scheduleSid(entry) || ''), hours: scheduleHours(entry) }))
      .filter((entry) => entry.id && validIds.has(entry.id))
    if (entries.length > 0) schedule[String(dow)] = entries
  }

  const holidays = (year?.holidays || [])
    .filter((h) => h?.date)
    .map((h) => ({
      date: String(h.date).slice(0, 10),
      name: String(h.name || 'Holiday')
        .trim()
        .slice(0, 80),
    }))

  return {
    name: String(year?.name || '')
      .trim()
      .slice(0, 120),
    start: String(year?.start || '').slice(0, 10),
    end: String(year?.end || '').slice(0, 10),
    target,
    subjects,
    schedule,
    holidays,
  }
}

/** Create a brand-new editable academic year with fresh subject IDs and empty records. */
export function buildImportedYear(sharedYear) {
  const idMap = new Map()
  const subjects = (sharedYear?.subjects || []).map((s) => {
    const nextId = uid()
    idMap.set(s.id, nextId)
    const next = { id: nextId, name: s.name, color: s.color }
    if (s.code) next.code = s.code
    if (s.type) next.type = s.type
    if (s.minPct != null) next.minPct = s.minPct
    return next
  })

  const schedule = {}
  for (let dow = 0; dow <= 6; dow++) {
    const raw = sharedYear?.schedule?.[dow] || sharedYear?.schedule?.[String(dow)] || []
    const mapped = raw
      .map((entry) => ({
        id: idMap.get(scheduleSid(entry)),
        hours: scheduleHours(entry),
      }))
      .filter((entry) => entry.id)
    if (mapped.length > 0) schedule[dow] = mapped
  }

  const holidays = (sharedYear?.holidays || []).map((h) => ({ date: h.date, name: h.name }))

  return {
    id: uid(),
    name: sharedYear?.name || '',
    start: sharedYear?.start || '',
    end: sharedYear?.end || '',
    target: sharedYear?.target || 75,
    subjects,
    schedule,
    holidays,
    records: {},
  }
}

/** Detect WhatsApp or Instagram in-app browsers where Google OAuth popups/redirects frequently fail. */
export function isInAppBrowser(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  return /WhatsApp|Instagram/i.test(String(ua || ''))
}

/** Build the canonical share URL using VITE_SITE_URL when configured, else current origin. */
export function shareUrlFor(shareId, originFallback = typeof window !== 'undefined' ? window.location.origin : '') {
  const base = (import.meta.env?.VITE_SITE_URL || originFallback || '').replace(/\/$/, '')
  return `${base}/s/${encodeURIComponent(shareId)}`
}
