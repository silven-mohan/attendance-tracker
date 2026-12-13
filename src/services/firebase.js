import { getApp, getApps, initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import {
  EmailAuthProvider,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth'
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
import { mergeUserData } from '../domain/calc'
import { SHARE_SCHEMA_VERSION, buildShareSnapshot, generateShareId, isValidShareId } from '../domain/share'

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

// 2. Initialize Firebase App Check before any Firebase service (Auth, Firestore).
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

/** Permanently delete all share links owned by a user. */
export const deleteUserShares = async (uid) => {
  const q = query(collection(db, 'shares'), where('ownerUid', '==', uid))
  const snaps = await getDocs(q)
  await Promise.all(snaps.docs.map((d) => deleteDoc(d.ref)))
  return snaps.size
}

/** Permanently delete the signed-in user's Firestore workspace document. */
export const deleteUserData = (uid) => deleteDoc(doc(db, 'users', uid))

/**
 * Reauthenticate the current user first, then delete all owned shares,
 * the Firestore user document, and finally the Firebase Auth user.
 */
export async function deleteAccountCompletely({
  currentUser = auth.currentUser,
  password = '',
  prepareDelete = null,
  deps = {},
} = {}) {
  if (!currentUser) throw new Error('No signed-in user found.')
  const providers = (currentUser.providerData || []).map((p) => p?.providerId).filter(Boolean)
  const hasPassword = providers.includes('password') && Boolean(currentUser.email)
  const hasGoogle = providers.includes('google.com')

  const reauthCredential = deps.reauthenticateWithCredential || reauthenticateWithCredential
  const reauthPopup = deps.reauthenticateWithPopup || reauthenticateWithPopup
  const deleteSharesFn = deps.deleteUserShares || deleteUserShares
  const deleteDataFn = deps.deleteUserData || deleteUserData
  const deleteAuthUserFn = deps.deleteUser || deleteUser

  if (hasPassword && (!hasGoogle || password)) {
    if (!password) {
      const err = new Error('Enter your current password to confirm account deletion.')
      err.code = 'auth/missing-password'
      throw err
    }
    const cred = EmailAuthProvider.credential(currentUser.email, password)
    await reauthCredential(currentUser, cred)
  } else if (hasGoogle) {
    await reauthPopup(currentUser, google)
  } else {
    const err = new Error('Please sign out and sign back in right before deleting your account.')
    err.code = 'auth/requires-recent-login'
    throw err
  }

  if (prepareDelete) await prepareDelete()
  await deleteSharesFn(currentUser.uid)
  await deleteDataFn(currentUser.uid)
  await deleteAuthUserFn(currentUser)
}
