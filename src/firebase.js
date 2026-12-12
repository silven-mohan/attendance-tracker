import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore'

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
const db = getFirestore(app)

// One document per user holds every academic year, subject, schedule and record.
export const load = async (uid) => {
  const s = await getDoc(doc(db, 'users', uid))
  return s.exists() ? s.data() : null
}
export const save = (uid, data) => setDoc(doc(db, 'users', uid), data)
