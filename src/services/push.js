// SPDX-License-Identifier: MIT

const MAX_SUBSCRIPTIONS = 5

export function isPushSupported() {
  return (
    typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
  )
}

export function getVapidPublicKey() {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim()
}

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i)
  }
  return out
}

export function getBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  } catch {
    return 'Asia/Kolkata'
  }
}

export function serializeSubscription(sub) {
  const json = typeof sub?.toJSON === 'function' ? sub.toJSON() : sub
  if (!json?.endpoint || !json?.keys?.p256dh || !json?.keys?.auth) return null
  return {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    updatedAt: Date.now(),
  }
}

export function upsertPushSubscription(existingList, serialized) {
  if (!serialized?.endpoint) return existingList || []
  const filtered = (existingList || []).filter((s) => s?.endpoint && s.endpoint !== serialized.endpoint)
  return [...filtered, serialized].slice(-MAX_SUBSCRIPTIONS)
}

export function removePushSubscription(existingList, endpoint) {
  if (!endpoint) return existingList || []
  return (existingList || []).filter((s) => s?.endpoint && s.endpoint !== endpoint)
}

export async function getActivePushEndpoint() {
  if (!isPushSupported()) return null
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager?.getSubscription()
    return sub?.endpoint || null
  } catch {
    return null
  }
}

function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export async function ensurePushSubscription() {
  if (!isPushSupported()) return null
  const vapidKey = getVapidPublicKey()
  if (!vapidKey) return null

  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) {
    await navigator.serviceWorker.register('/sw.js')
  }
  const readyReg = await navigator.serviceWorker.ready
  const expectedKey = urlBase64ToUint8Array(vapidKey)
  let sub = await readyReg.pushManager.getSubscription()
  if (sub && sub.options?.applicationServerKey) {
    const existingKey = new Uint8Array(sub.options.applicationServerKey)
    if (!bytesEqual(existingKey, expectedKey)) {
      await sub.unsubscribe().catch(() => {})
      sub = null
    }
  }
  if (!sub) {
    sub = await readyReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKey,
    })
  }
  return serializeSubscription(sub)
}

export async function unsubscribeCurrentPush() {
  if (!isPushSupported()) return null
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager?.getSubscription()
    if (!sub) return null
    const endpoint = sub.endpoint
    await sub.unsubscribe()
    return endpoint
  } catch {
    return null
  }
}
