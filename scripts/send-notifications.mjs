// SPDX-License-Identifier: MIT

import { pathToFileURL } from 'node:url'
import { sendNotification, setVapidDetails } from 'web-push'
import { getFirestoreAccessToken } from '../api/share-og.js'
import { monthName } from '../src/constants.js'
import { conducted, iso, logged, stats, tally, uid } from '../src/domain/calc.js'
import { computeRecoveryPlan, evaluateDailyChecks } from '../src/domain/events.js'

const FIRESTORE_BASE = 'https://firestore.googleapis.com/v1'
const MAX_NOTIF_HISTORY = 30

export function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null
  if ('nullValue' in val) return null
  if ('stringValue' in val) return val.stringValue
  if ('booleanValue' in val) return Boolean(val.booleanValue)
  if ('integerValue' in val) return Number(val.integerValue)
  if ('doubleValue' in val) return Number(val.doubleValue)
  if ('timestampValue' in val) return val.timestampValue
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => fromFirestoreValue(v))
  }
  if ('mapValue' in val) {
    const out = {}
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = fromFirestoreValue(v)
    }
    return out
  }
  return null
}

export function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null }
  if (typeof val === 'string') return { stringValue: val }
  if (typeof val === 'boolean') return { booleanValue: val }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null }
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val }
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } }
  }
  if (typeof val === 'object') {
    const fields = {}
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v)
    }
    return { mapValue: { fields } }
  }
  return { stringValue: String(val) }
}

export function localDateParts(now = new Date(), timeZone = 'Asia/Kolkata') {
  const safeTz = (() => {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)
      return timeZone
    } catch {
      return 'Asia/Kolkata'
    }
  })()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (type) => parts.find((p) => p.type === type)?.value
  const year = Number(get('year'))
  const month = Number(get('month'))
  const day = Number(get('day'))
  const hour = Number(get('hour')) % 24
  const today = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return { year, month, day, hour, today, timeZone: safeTz }
}

export function evaluateUserPushNotifications({ userData, now = new Date(), siteUrl = '' }) {
  if (!userData || typeof userData !== 'object') {
    return { pushes: [], nextPrefs: null, changed: false }
  }
  const prefs = structuredClone(userData.prefs || {})
  const subs = (prefs.pushSubscriptions || []).filter((s) => s?.endpoint && s?.keys?.p256dh && s?.keys?.auth)
  if (prefs.pushEnabled === false || subs.length === 0) {
    return { pushes: [], nextPrefs: prefs, changed: false }
  }

  const years = Array.isArray(userData.years) ? userData.years : []
  const y = years.find((q) => q?.id === userData.activeId) || years.find((q) => !q?.archived) || years[0]
  if (!y || y.archived || !y.start || !y.end) {
    return { pushes: [], nextPrefs: prefs, changed: false }
  }

  const { year: yrNum, month: moNum, hour, today } = localDateParts(now, prefs.timezone || 'Asia/Kolkata')
  const base = siteUrl ? siteUrl.replace(/\/$/, '') : ''
  const link = (path) => (base ? `${base}${path}` : path)

  const pushes = []
  const newNotifs = []
  let changed = false
  const nowTs = now.getTime()

  const addNotification = (ev, url, tag) => {
    pushes.push({
      title: ev.title,
      body: ev.body,
      url: link(url),
      tag,
    })
    newNotifs.push({
      id: uid(),
      type: ev.type,
      severity: ev.severity || 'info',
      icon: ev.icon || 'ℹ',
      title: ev.title,
      body: ev.body,
      actionDate: ev.actionDate || null,
      ts: nowTs,
      read: false,
    })
    changed = true
  }

  // 1. Daily attendance check-in reminder
  const heldToday = (y.subjects || []).reduce((sum, s) => sum + conducted(y, today, s.id), 0)
  if (
    today >= y.start &&
    today <= y.end &&
    heldToday > 0 &&
    !logged(y.records?.[today]) &&
    prefs.lastPrompt !== today
  ) {
    prefs.lastPrompt = today
    addNotification(
      {
        type: 'daily_checkin',
        severity: 'info',
        icon: 'ℹ',
        title: 'How was today?',
        body: `You had ${heldToday} ${heldToday === 1 ? 'class' : 'classes'} today. Tap to log attendance or mark a holiday.`,
        actionDate: today,
      },
      `/?tab=log&date=${today}`,
      `daily-checkin-${today}`
    )
  }

  // 2. Evening tomorrow_tip & unmarked_days reminders
  const shownMap = ((prefs.shownEvents ||= {})[y.id] ||= {})
  const daily = evaluateDailyChecks({ year: y, today, nowHour: Math.max(18, hour), shownMap })
  if (daily.shownKeys.length > 0) {
    for (const k of daily.shownKeys) shownMap[k] = true
    for (const ev of daily.events) {
      addNotification(ev, `/?tab=log&date=${ev.actionDate || today}`, `${ev.type}-${today}`)
    }
  }

  // 3. Recovery plan & low buffer alerts per subject
  const st = stats(y, today)
  for (const r of st.rows) {
    if (r.cond === 0) continue
    if (r.pct != null && r.pct < r.target && r.need > 0 && r.need <= r.remaining) {
      const key = `push-recovery-${r.id}-${r.need}`
      if (!shownMap[key]) {
        shownMap[key] = true
        const plan = computeRecoveryPlan(y, r, today)
        addNotification(
          {
            type: 'recovery_plan',
            severity: 'info',
            icon: '→',
            title: `Recovery plan: ${r.name}`,
            body: `${r.pct.toFixed(1)}% (min ${r.target}%). Attend next ${r.need} ${r.need === 1 ? 'class' : 'classes'}${plan?.expectedDate ? ` to recover by ${plan.expectedDate}` : ''}.`,
          },
          '/?tab=reports',
          `recovery-${r.id}`
        )
      }
      continue
    }

    if (r.pct != null && r.pct >= r.target && r.remaining > 0 && r.spare >= 0 && r.spare <= 2) {
      const key = `low-buffer-${r.id}`
      if (!shownMap[key]) {
        shownMap[key] = true
        addNotification(
          {
            type: 'low_buffer',
            severity: 'warn',
            icon: '!',
            title: `Low buffer: ${r.name}`,
            body:
              r.spare === 0
                ? `0 classes can be missed in ${r.name} without falling below ${r.target}%.`
                : `${r.spare} or fewer classes can be missed in ${r.name} (${r.spare} left).`,
          },
          '/?tab=overview',
          `low-buffer-${r.id}`
        )
      }
    }
  }

  // 4. Previous month report ready alert
  const prevStart = new Date(yrNum, moNum - 2, 1)
  const prevEnd = new Date(yrNum, moNum - 1, 0)
  const prevYm = iso(prevStart).slice(0, 7)
  const prevEndIso = iso(prevEnd)
  const repKey = `${y.id}${prevYm}`
  if (prevEndIso >= y.start && prevYm <= y.end.slice(0, 7) && !prefs.reported?.[repKey]) {
    ;(prefs.reported ||= {})[repKey] = true
    const rows = tally(y, (d) => d.startsWith(prevYm), today)
    const c = rows.reduce((sum, r) => sum + r.cond, 0)
    const a = rows.reduce((sum, r) => sum + r.att, 0)
    addNotification(
      {
        type: 'monthly_report',
        severity: 'info',
        icon: '▤',
        title: `${monthName(prevYm)} report is ready`,
        body: c ? `You attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.',
      },
      '/?tab=reports',
      `monthly-report-${prevYm}`
    )
  }

  if (newNotifs.length > 0) {
    prefs.notifications = [...newNotifs, ...(prefs.notifications || [])].slice(0, MAX_NOTIF_HISTORY)
  }

  // Cap outbound push count per run to 3 (collapse extras into a digest)
  let outboundPushes = pushes
  if (pushes.length > 3) {
    outboundPushes = [
      pushes[0],
      pushes[1],
      {
        title: `${pushes.length - 2} more attendance updates`,
        body: pushes
          .slice(2)
          .map((p) => p.title)
          .join(' · '),
        url: link('/?tab=overview'),
        tag: `att-digest-${today}`,
      },
    ]
  }

  return { pushes: outboundPushes, nextPrefs: prefs, changed }
}

export async function listAllUserDocs({ projectId, accessToken, targetUid = '', fetchImpl = fetch }) {
  const headers = { Authorization: `Bearer ${accessToken}` }
  if (targetUid) {
    const url = `${FIRESTORE_BASE}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(targetUid)}`
    const res = await fetchImpl(url, { headers })
    if (res.status === 404) return []
    if (!res.ok) throw new Error(`Firestore read failed (${res.status})`)
    const doc = await res.json()
    return [{ uid: targetUid, data: fromFirestoreValue({ mapValue: { fields: doc.fields || {} } }) }]
  }

  const out = []
  let pageToken = ''
  do {
    const qs = new URLSearchParams({ pageSize: '100' })
    if (pageToken) qs.set('pageToken', pageToken)
    const url = `${FIRESTORE_BASE}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users?${qs.toString()}`
    const res = await fetchImpl(url, { headers })
    if (!res.ok) throw new Error(`Firestore list failed (${res.status})`)
    const json = await res.json()
    for (const doc of json.documents || []) {
      const uidPart = doc.name?.split('/').pop()
      if (uidPart) {
        out.push({ uid: uidPart, data: fromFirestoreValue({ mapValue: { fields: doc.fields || {} } }) })
      }
    }
    pageToken = json.nextPageToken || ''
  } while (pageToken)
  return out
}

export async function patchUserPrefs({ projectId, uid: userId, prefs, accessToken, fetchImpl = fetch }) {
  const url = `${FIRESTORE_BASE}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(userId)}?updateMask.fieldPaths=prefs`
  const res = await fetchImpl(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: { prefs: toFirestoreValue(prefs) } }),
  })
  if (!res.ok) {
    throw new Error(`Firestore patch failed for ${userId} (${res.status})`)
  }
}

export async function runNotificationJob({
  projectId = process.env.VITE_FIREBASE_PROJECT_ID || '',
  serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
  vapidPublicKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '',
  vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '',
  vapidSubject = process.env.VAPID_SUBJECT || 'mailto:silven667@gmail.com',
  siteUrl = process.env.VITE_SITE_URL || 'https://attendance-tracker-rho-one.vercel.app',
  targetUid = process.env.TARGET_UID || '',
  dryRun = process.env.DRY_RUN === 'true',
  sendTest = process.env.SEND_TEST === 'true',
  now = new Date(),
  fetchImpl = fetch,
  sendPush = (sub, payload) => sendNotification(sub, JSON.stringify(payload)),
} = {}) {
  const cleanPublic = String(vapidPublicKey || '').trim()
  const cleanPrivate = String(vapidPrivateKey || '').trim()
  const rawSubject = String(vapidSubject || 'mailto:silven667@gmail.com').trim()
  const normalizedSubject =
    rawSubject.includes('@') && !/^https?:/i.test(rawSubject) && !rawSubject.startsWith('mailto:')
      ? `mailto:${rawSubject}`
      : rawSubject

  if (!projectId || !serviceAccountJson) {
    throw new Error('Missing VITE_FIREBASE_PROJECT_ID or FIREBASE_SERVICE_ACCOUNT_JSON.')
  }
  if (!dryRun && (!cleanPublic || !cleanPrivate)) {
    throw new Error('Missing VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY.')
  }
  if (!dryRun) {
    setVapidDetails(normalizedSubject, cleanPublic, cleanPrivate)
  }

  const accessToken = await getFirestoreAccessToken(serviceAccountJson, fetchImpl, now.getTime())
  if (!accessToken) {
    throw new Error('Could not obtain Google OAuth2 access token from FIREBASE_SERVICE_ACCOUNT_JSON.')
  }

  const users = await listAllUserDocs({ projectId, accessToken, targetUid, fetchImpl })
  const summary = {
    usersScanned: users.length,
    optedInUsers: 0,
    noPushSubUsers: 0,
    usersWithDueEvents: 0,
    alreadyUpToDateUsers: 0,
    pushesSent: 0,
    pushFailures: 0,
    deadEndpointsRemoved: 0,
    dryRun,
    sendTest,
  }
  const base = siteUrl ? siteUrl.replace(/\/$/, '') : ''

  for (const { uid: userId, data } of users) {
    const subs = (data?.prefs?.pushSubscriptions || []).filter((s) => s?.endpoint && s?.keys?.p256dh && s?.keys?.auth)
    if (data?.prefs?.pushEnabled === false || subs.length === 0) {
      summary.noPushSubUsers++
      continue
    }
    summary.optedInUsers++

    let outboundPushes
    let nextPrefs = structuredClone(data.prefs || {})
    let shouldPatchPrefs = false

    if (sendTest) {
      outboundPushes = [
        {
          title: 'Attendance Tracker — Push Test',
          body: 'Background push alerts are working on this device.',
          url: base ? `${base}/?tab=overview` : '/?tab=overview',
          tag: 'att-push-test',
        },
      ]
      summary.usersWithDueEvents++
    } else {
      const evaluated = evaluateUserPushNotifications({ userData: data, now, siteUrl })
      if (!evaluated.changed || evaluated.pushes.length === 0) {
        summary.alreadyUpToDateUsers++
        continue
      }
      summary.usersWithDueEvents++
      outboundPushes = evaluated.pushes
      nextPrefs = evaluated.nextPrefs
      shouldPatchPrefs = true
    }

    const deadEndpoints = new Set()
    for (const pushPayload of outboundPushes) {
      if (dryRun) {
        console.log(`[dry-run] uid=${userId} tag=${pushPayload.tag} title="${pushPayload.title}"`)
        summary.pushesSent++
        continue
      }
      for (const sub of subs) {
        if (deadEndpoints.has(sub.endpoint)) continue
        try {
          await sendPush({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload)
          summary.pushesSent++
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            deadEndpoints.add(sub.endpoint)
          } else {
            summary.pushFailures++
            console.warn(
              `Push failed for uid=${userId} status=${err?.statusCode || 'unknown'}: ${err?.body || err?.message || err}`
            )
          }
        }
      }
    }

    if (deadEndpoints.size > 0) {
      nextPrefs.pushSubscriptions = (nextPrefs.pushSubscriptions || []).filter((s) => !deadEndpoints.has(s.endpoint))
      summary.deadEndpointsRemoved += deadEndpoints.size
      shouldPatchPrefs = true
    }

    if (!dryRun && shouldPatchPrefs) {
      await patchUserPrefs({ projectId, uid: userId, prefs: nextPrefs, accessToken, fetchImpl })
    }
  }

  return summary
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runNotificationJob()
    .then((summary) => {
      console.log('Notification run complete:', JSON.stringify(summary))
    })
    .catch((err) => {
      console.error('Notification run failed:', err)
      process.exit(1)
    })
}
