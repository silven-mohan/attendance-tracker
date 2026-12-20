// SPDX-License-Identifier: MIT

import { uid, scheduleSid, scheduleHours } from './calc.js'

export const SHARE_SCHEMA_VERSION = 1

const SHARE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const SHARE_ID_RE = /^[A-Za-z0-9_-]{16,64}$/

function toBase64Url(str) {
  const bytes = new globalThis.TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return globalThis.btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token) {
  const clean = String(token || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4))
  const bin = globalThis.atob(clean + pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return new globalThis.TextDecoder().decode(bytes)
}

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

/** Build a sanitized structure-only snapshot; never includes records, email, displayName, or prefs. */
export function buildShareSnapshot(year) {
  const rawTarget = Number(year?.target)
  const target = Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 100 ? Math.round(rawTarget) : 75

  const subjects = (year?.subjects || []).slice(0, 40).map((s) => {
    const out = {
      id: String(s.id),
      name:
        String(s.name || '')
          .trim()
          .slice(0, 80) || 'Subject',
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
    .slice(0, 150)
    .map((h) => ({
      date: String(h.date).slice(0, 10),
      name:
        String(h.name || 'Holiday')
          .trim()
          .slice(0, 80) || 'Holiday',
    }))

  return {
    name:
      String(year?.name || '')
        .trim()
        .slice(0, 120) || 'Academic Year',
    start: String(year?.start || '').slice(0, 10),
    end: String(year?.end || '').slice(0, 10),
    target,
    subjects,
    schedule,
    holidays,
  }
}

/** Encode a sanitized academic year snapshot into a stateless URL hash token. */
export function encodeInlineShare(year) {
  return toBase64Url(JSON.stringify({ v: SHARE_SCHEMA_VERSION, year: buildShareSnapshot(year) }))
}

/** Decode and validate an inline #share=... token, returning the sanitized year or null. */
export function decodeInlineShare(token) {
  try {
    const parsed = JSON.parse(fromBase64Url(token))
    if (!parsed || parsed.v !== SHARE_SCHEMA_VERSION || !parsed.year?.name || !Array.isArray(parsed.year?.subjects)) {
      return null
    }
    return buildShareSnapshot(parsed.year)
  } catch {
    return null
  }
}

/** Extract share route info from a URL pathname (/s/{shareId}) or hash (#share=...). */
export function extractShareRoute(pathname = '', hash = '') {
  const hashStr = String(hash || '')
  if (hashStr.startsWith('#share=')) {
    const token = hashStr.slice('#share='.length)
    const inlineYear = decodeInlineShare(token)
    return inlineYear
      ? { id: 'inline', valid: true, inlineYear, rawHash: hashStr }
      : { id: 'inline', valid: false, rawHash: hashStr }
  }
  const match = String(pathname || '').match(/^\/s\/([^/?#]+)\/?$/)
  if (!match) return null
  const id = decodeURIComponent(match[1])
  return { id, valid: isValidShareId(id) }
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

/** Build the canonical share URL preferring the live browser origin when available. */
export function shareUrlFor(shareId, originFallback = typeof window !== 'undefined' ? window.location.origin : '') {
  const base = (originFallback || import.meta.env?.VITE_SITE_URL || '').replace(/\/$/, '')
  return `${base}/s/${encodeURIComponent(shareId)}`
}

/** Build a portable stateless share URL (#share=...) that works without backend permissions. */
export function inlineShareUrlFor(year, originFallback = typeof window !== 'undefined' ? window.location.origin : '') {
  const base = (originFallback || import.meta.env?.VITE_SITE_URL || '').replace(/\/$/, '')
  return `${base}/#share=${encodeInlineShare(year)}`
}
