import { getApp, getApps, initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getMessaging, getToken, isSupported as isMessagingSupported } from 'firebase/messaging'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore'
import { mergeUserData } from './calc'
import { SHARE_SCHEMA_VERSION, buildShareSnapshot, generateShareId, isValidShareId } from './share'

const e = import.meta.env
const appConfig = {
  apiKey: e.VITE_FIREBASE_API_KEY,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: e.VITE_FIREBASE_PROJECT_ID,
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: e.VITE_FIREBASE_APP_ID,
}

// 1. Initialize Firebase App (guard against duplicate initialization during HMR/SSR).
const app = getApps().length ? getApp() : initializeApp(appConfig)

// 2. Initialize Firebase App Check before any Firebase service (Auth, Firestore, Messaging).
const recaptchaEnterpriseSiteKey = e.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
if (typeof window !== 'undefined' && recaptchaEnterpriseSiteKey) {
  // Use Firebase App Check Debug Provider in local Vite dev only (stripped from production builds).
  if (e.DEV) {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN = e.VITE_APPCHECK_DEBUG_TOKEN || true
  }
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  } catch {
    // Ignore duplicate App Check init during HMR
  }
}

// 3. Initialize Firebase services after App Check.
export const auth = getAuth(app)
export const google = new GoogleAuthProvider()

const db = typeof window !== 'undefined'
  ? (() => {
      try {
        return initializeFirestore(app, {
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
        })
      } catch {
        return getFirestore(app)
      }
    })()
  : getFirestore(app)

const isOfflineError = (err) => {
  const code = err?.code || ''
  return code === 'unavailable' || code === 'failed-precondition' || (typeof navigator !== 'undefined' && navigator.onLine === false)
}

// One document per user holds every academic year, subject, schedule and record.
export const load = async (uid) => {
  const s = await getDoc(doc(db, 'users', uid))
  return s.exists() ? s.data() : null
}

/** Subscribe to user document changes (including local cache metadata) for multi-device sync. */
export const subscribeUser = (uid, onNext, onError) =>
  onSnapshot(
    doc(db, 'users', uid),
    { includeMetadataChanges: true },
    (snap) => {
      onNext({
        data: snap.exists() ? snap.data() : null,
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      })
    },
    onError
  )

/**
 * Save user data with a transactional 3-way merge when online so concurrent device edits
 * combine instead of overwriting, falling back to Firestore's offline write queue when offline.
 */
export const save = async (uid, localData, baseData = null) => {
  const ref = doc(db, 'users', uid)
  const offlineFallback = () => {
    const payload = { ...localData, rev: Math.max(Number(baseData?.rev) || 0, Number(localData?.rev) || 0) + 1 }
    // Queue in local persistence cache; server acknowledgement resolves once online.
    const pending = setDoc(ref, payload)
    return { queuedOffline: true, data: payload, pending }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return offlineFallback()
  }

  try {
    const savedPayload = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref)
      const remote = snap.exists() ? snap.data() : null
      const merged = remote ? mergeUserData(baseData, localData, remote) : localData
      const nextRev = Math.max(Number(baseData?.rev) || 0, Number(remote?.rev) || 0, Number(localData?.rev) || 0) + 1
      const payload = { ...merged, rev: nextRev }
      tx.set(ref, payload)
      return payload
    })
    return { queuedOffline: false, data: savedPayload }
  } catch (err) {
    if (isOfflineError(err)) {
      return offlineFallback()
    }
    throw err
  }
}

/** Create an immutable structure-only share snapshot under shares/{shareId}. */
export const createShare = async (uid, year) => {
  const shareId = generateShareId(22)
  const payload = {
    schemaVersion: SHARE_SCHEMA_VERSION,
    ownerUid: uid,
    createdAt: serverTimestamp(),
    year: buildShareSnapshot(year),
  }
  await setDoc(doc(db, 'shares', shareId), payload)
  return { id: shareId, ...payload, createdAtMs: Date.now() }
}

/** Fetch a shared academic structure snapshot by ID; returns null if missing or invalid. */
export const getShare = async (shareId) => {
  if (!isValidShareId(shareId)) return { status: 'invalid' }
  const snap = await getDoc(doc(db, 'shares', shareId))
  if (!snap.exists()) return { status: 'missing' }
  const data = snap.data()
  if ((Number(data?.schemaVersion) || 0) > SHARE_SCHEMA_VERSION) {
    return { status: 'unsupported', share: { id: snap.id, ...data } }
  }
  if (!data?.year?.name || !Array.isArray(data?.year?.subjects)) {
    return { status: 'invalid' }
  }
  return { status: 'ok', share: { id: snap.id, ...data } }
}

/** List all shares created by the current owner, sorted newest-first. */
export const listMyShares = async (uid) => {
  const q = query(collection(db, 'shares'), where('ownerUid', '==', uid))
  const snaps = await getDocs(q)
  const items = snaps.docs.map((d) => {
    const data = d.data()
    const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : (Number(data.createdAt) || 0)
    return { id: d.id, ...data, createdAtMs: ts }
  })
  return items.sort((a, b) => b.createdAtMs - a.createdAtMs)
}

/** Permanently delete an owner's share link. */
export const deleteShare = (shareId) => deleteDoc(doc(db, 'shares', shareId))

/** Permanently delete the signed-in user's Firestore workspace document. */
export const deleteUserData = (uid) => deleteDoc(doc(db, 'users', uid))

/** Register an FCM push token using the active service worker when VAPID key is configured. */
export const registerPushToken = async () => {
  if (typeof window === 'undefined') return { supported: false, reason: 'SSR' }
  const vapidKey = e.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) return { supported: false, reason: 'Push VAPID key not configured.' }
  const supported = await isMessagingSupported().catch(() => false)
  if (!supported || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return { supported: false, reason: 'Push messaging is not supported in this browser.' }
  }
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return { supported: true, granted: false, reason: 'Notification permission denied.' }
  const reg = await navigator.serviceWorker.ready
  const messaging = getMessaging(app)
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: reg })
  return { supported: true, granted: true, token }
}
