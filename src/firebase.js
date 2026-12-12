import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore'
import { mergeUserData } from './calc'

const e = import.meta.env
const app = initializeApp({
  apiKey: e.VITE_FIREBASE_API_KEY,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: e.VITE_FIREBASE_PROJECT_ID,
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: e.VITE_FIREBASE_APP_ID,
})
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
