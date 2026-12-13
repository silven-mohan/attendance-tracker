// SPDX-License-Identifier: MIT

import { Buffer } from 'node:buffer'
import { createSign } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const SHARE_ID_RE = /^[A-Za-z0-9_-]{16,64}$/
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DATASTORE_SCOPE = 'https://www.googleapis.com/auth/datastore'

let cachedToken = null

function base64Url(input) {
  return Buffer.from(input).toString('base64url')
}

export function resetShareOgTokenCache() {
  cachedToken = null
}

/**
 * Exchange a Firebase service account JSON credential for a short-lived Google OAuth2
 * Bearer token so Firestore reads succeed even when App Check enforcement is enabled.
 */
export async function getFirestoreAccessToken(
  serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  fetchImpl = fetch,
  nowMs = Date.now()
) {
  if (!serviceAccountJson) return null
  if (cachedToken && cachedToken.expiresAt - 60_000 > nowMs) {
    return cachedToken.token
  }
  let creds
  try {
    creds = typeof serviceAccountJson === 'string' ? JSON.parse(serviceAccountJson) : serviceAccountJson
  } catch {
    return null
  }
  if (!creds?.client_email || !creds?.private_key) return null

  const iat = Math.floor(nowMs / 1000)
  const exp = iat + 3600
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: DATASTORE_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat,
      exp,
    })
  )
  const signingInput = `${header}.${claims}`
  const signer = createSign('RSA-SHA256')
  signer.update(signingInput)
  signer.end()
  const sig = signer.sign(String(creds.private_key).replace(/\\n/g, '\n')).toString('base64url')
  const assertion = `${signingInput}.${sig}`

  const res = await fetchImpl(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${encodeURIComponent(assertion)}`,
  })
  if (!res.ok) return null
  const json = await res.json()
  if (!json?.access_token) return null
  const ttlSec = Number(json.expires_in) || 3600
  cachedToken = { token: json.access_token, expiresAt: nowMs + ttlSec * 1000 }
  return cachedToken.token
}

export async function fetchShareMetadata({
  shareId,
  projectId,
  serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  fetchImpl = fetch,
}) {
  if (!SHARE_ID_RE.test(shareId) || !projectId) return null
  const apiUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/shares/${encodeURIComponent(shareId)}`
  const headers = {}
  const accessToken = await getFirestoreAccessToken(serviceAccountJson, fetchImpl)
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }
  const r = await fetchImpl(apiUrl, { headers })
  if (!r.ok) return null
  const doc = await r.json()
  return parseFirestoreShare(doc)
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Parse public non-personal structure metadata from a Firestore REST document response. */
export function parseFirestoreShare(doc) {
  const year = doc?.fields?.year?.mapValue?.fields
  if (!year) return null
  const name = year.name?.stringValue || 'Shared Academic Year'
  const start = year.start?.stringValue || ''
  const end = year.end?.stringValue || ''
  const target = Number(year.target?.integerValue || year.target?.doubleValue || 75)
  const subjects = year.subjects?.arrayValue?.values || []
  const subjectCount = subjects.length
  const holidays = year.holidays?.arrayValue?.values || []
  return {
    name,
    start,
    end,
    target,
    subjectCount,
    holidayCount: holidays.length,
  }
}

/** Rewrite head SEO/OG meta tags in index.html for a /s/{shareId} preview (noindex, no personal data). */
export function injectShareMeta(html, { shareId, shareMeta, siteUrl }) {
  const cleanSite = String(siteUrl || 'https://attendance-tracker.vercel.app').replace(/\/$/, '')
  const canonicalUrl = `${cleanSite}/s/${encodeURIComponent(shareId)}`
  const title = shareMeta
    ? `${shareMeta.name} — Shared Timetable · Attendance Tracker`
    : 'Shared Timetable · Attendance Tracker'
  const description = shareMeta
    ? `Import ${shareMeta.name} (${shareMeta.subjectCount} subjects${shareMeta.start && shareMeta.end ? `, ${shareMeta.start} to ${shareMeta.end}` : ''}, ${shareMeta.target}% target) into Attendance Tracker.`
    : 'Import a shared class timetable, subjects, and holidays into Attendance Tracker.'
  const imageUrl = `${cleanSite}/og-image.png`

  const t = escapeHtml(title)
  const d = escapeHtml(description)
  const u = escapeHtml(canonicalUrl)
  const img = escapeHtml(imageUrl)

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, '<meta name="robots" content="noindex, nofollow" />')
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${d}" />`)
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${u}" />`)
    .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${u}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${t}" />`)
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${d}" />`
    )
    .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${img}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${t}" />`)
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${d}" />`
    )
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${img}" />`)
}

export default async function handler(req, res) {
  const shareId = String(req.query?.id || '').trim()
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'attendance-tracker.vercel.app'
  const proto = req.headers?.['x-forwarded-proto'] || 'https'
  const siteUrl = (process.env.VITE_SITE_URL || `${proto}://${host}`).replace(/\/$/, '')

  let shareMeta = null
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || ''
  if (SHARE_ID_RE.test(shareId) && projectId) {
    try {
      shareMeta = await fetchShareMetadata({ shareId, projectId })
    } catch {
      // Fall back to generic share OG tags on transient network errors
    }
  }

  let html = ''
  const distPath = resolve(process.cwd(), 'dist', 'index.html')
  if (existsSync(distPath)) {
    html = readFileSync(distPath, 'utf8')
  } else {
    try {
      const r = await fetch(`${siteUrl}/index.html`)
      if (r.ok) html = await r.text()
    } catch {}
  }

  if (!html) {
    html = `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>Attendance Tracker</title><meta name="robots" content="noindex, nofollow" /><meta name="description" content="" /><link rel="canonical" href="${escapeHtml(siteUrl)}" /><meta property="og:url" content="" /><meta property="og:title" content="" /><meta property="og:description" content="" /><meta property="og:image" content="" /><meta name="twitter:title" content="" /><meta name="twitter:description" content="" /><meta name="twitter:image" content="" /></head><body><div id="root"></div></body></html>`
  }

  const outHtml = injectShareMeta(html, { shareId, shareMeta, siteUrl })
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  res.status(200).send(outHtml)
}
