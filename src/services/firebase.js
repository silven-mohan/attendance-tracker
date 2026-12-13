// SPDX-License-Identifier: MIT

import { getApp, getApps, initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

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

export const db =
  typeof window !== 'undefined'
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
