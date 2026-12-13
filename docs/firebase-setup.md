# Firebase Setup

## 1. Create Project & Enable Providers

1. Create a project in the [Firebase Console](https://console.firebase.google.com/) and register a **Web App**.
2. Under **Authentication → Sign-in method**, enable:
   - **Email/Password**
   - **Google**
3. Under **Authentication → Settings → Authorized domains**, add `localhost` (for local dev) and your production/preview Vercel domains.
4. Create a **Cloud Firestore** database.

## 2. Security Rules

Security rules are tracked in [`firestore.rules`](../firestore.rules) and configured for deployment via [`firebase.json`](../firebase.json):

- `users/{uid}`: Read/write allowed only when `request.auth != null && request.auth.uid == uid`.
- `shares/{shareId}`:
  - `get`: Allowed for valid ID lengths (`16..64`) so share preview routes work before sign-in.
  - `list` & `delete`: Allowed only when `request.auth != null && resource.data.ownerUid == request.auth.uid`.
  - `create`: Allowed only for authenticated owners matching `schemaVersion == 1`, `serverTimestamp()`, strict `year` field whitelist, and no personal attendance `records`.
  - `update`: Always denied (shares are immutable).

Deploy rules with the Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

## 3. Environment Variables

Copy `.env.example` to `.env` and populate the six `VITE_FIREBASE_*` keys from your Firebase Web App config:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

## 4. App Check (reCAPTCHA Enterprise)

Client-side App Check is initialized in [`src/services/firebase.js`](../src/services/firebase.js) whenever `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` is set:

1. Enable **App Check** in Firebase Console and register your Web App with **reCAPTCHA Enterprise**.
2. Set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` in `.env` (and Vercel environment variables).
3. For local Vite dev (`npm run dev`), set `VITE_APPCHECK_DEBUG_TOKEN=true` (or a registered debug token UUID) in `.env` and register the printed debug token in Firebase Console → App Check → Apps → Manage debug tokens. Debug tokens are only enabled when `import.meta.env.DEV` is true and are never active in production builds.

### Firestore Enforcement & `/api/share-og.js`

[`api/share-og.js`](../api/share-og.js) reads `shares/{shareId}` over the Firestore REST API to inject Open Graph tags for `/s/:shareId` links.

- **If Firestore App Check enforcement is OFF**: unauthenticated REST reads work using `VITE_FIREBASE_PROJECT_ID` alone.
- **If Firestore App Check enforcement is ON**: unauthenticated Firestore REST calls are rejected by Firebase. To keep dynamic `/s/:shareId` OG tags working when enforcement is enabled, configure the server-only `FIREBASE_SERVICE_ACCOUNT_JSON` environment variable in Vercel (containing a GCP service account JSON with Firestore read access). `api/share-og.js` exchanges a signed JWT for an OAuth2 `Bearer` token via `node:crypto` with zero extra runtime dependencies.

## 5. Testing Rules Locally

Rules tests live in [`tests/firestore.rules.test.js`](../tests/firestore.rules.test.js) and require Java (`>= 21`) for the Firestore Emulator:

```bash
npm run test:rules
```
