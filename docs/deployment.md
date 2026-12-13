# Deployment

Attendance Tracker is configured for **Vercel** static hosting plus one serverless function ([`api/share-og.js`](../api/share-og.js)) and **Firebase** rules deployment ([`firebase.json`](../firebase.json)).

## Vercel Configuration

[`vercel.json`](../vercel.json) configures:

- Build command: `npm run build` (`dist/` output directory)
- Function bundle: `api/share-og.js` with `includeFiles: "dist/index.html"`
- Rewrites:
  - `/s/:shareId` → `/api/share-og?id=:shareId`
  - `/(.*)` → `/index.html` (SPA fallback)

[`vite.config.js`](../vite.config.js) (`siteUrlPlugin`) replaces the default `https://attendance-tracker.vercel.app` URL in `index.html`, `dist/sitemap.xml`, and `dist/robots.txt` using the first available variable from:

1. `VITE_SITE_URL`
2. `VERCEL_PROJECT_PRODUCTION_URL` (`https://...`)
3. `VERCEL_URL` (`https://...`)

## Required Vercel Environment Variables

Set these in **Vercel Project Settings → Environment Variables**:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_SITE_URL` (recommended for canonical links and share URLs)
- `VITE_VAPID_PUBLIC_KEY` (optional, enables background Web Push subscriptions in browser/PWA)
- `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` (optional, enables App Check)
- `FIREBASE_SERVICE_ACCOUNT_JSON` (optional server-only secret; required only if Firestore App Check enforcement is enabled and you want dynamic OG previews on `/s/:shareId`)

Do **not** set `VITE_APPCHECK_DEBUG_TOKEN` in Vercel production environments.

## GitHub Actions Workflows

1. **CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml))**:
   Runs on pushes and PRs to `main` / `master`:
   - `npm ci`
   - `npm run lint`
   - `npm run format:check`
   - `npm run test:coverage`
   - `npm run test:rules` (with Java 21 + Firestore Emulator)
   - `npm run build` (using repository secrets or CI placeholder Firebase values)
   - `npm run audit:contrast`
   - `npm run test:ssr`
   - `npm run test:e2e` (Playwright Chromium smoke suite)

2. **Manual Deploy ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml))**:
   Triggered via `workflow_dispatch` (`production` or `preview`). It first runs the full CI verification workflow (`needs: verify`) before pulling Vercel env, building prebuilt artifacts, and deploying via Vercel CLI.
   Required GitHub Repository Secrets for manual deploy: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

3. **Scheduled Push Notifications ([`.github/workflows/notifications.yml`](../.github/workflows/notifications.yml))**:
   Runs daily at `13:00 UTC` (`18:30 IST`) and via `workflow_dispatch` (with optional `dry_run` and `target_uid` inputs) to evaluate and send Web Push notifications to opted-in users via [`scripts/send-notifications.mjs`](../scripts/send-notifications.mjs).
   - Generate a VAPID key pair locally: `npx web-push generate-vapid-keys`
   - Download a service account JSON in **Firebase Console → Project settings → Service accounts → Generate new private key**.
   - Set `VITE_VAPID_PUBLIC_KEY` in **Vercel Environment Variables** (and redeploy), plus GitHub Secret `VITE_VAPID_PUBLIC_KEY` if deploying via Actions.
   - Set these **GitHub Repository Secrets**:
     - `FIREBASE_SERVICE_ACCOUNT_JSON` (full contents of the downloaded service account JSON)
     - `VITE_FIREBASE_PROJECT_ID`
     - `VAPID_PUBLIC_KEY`
     - `VAPID_PRIVATE_KEY`
     - `VAPID_SUBJECT` _(optional, e.g. `mailto:you@example.com`)_
     - `VITE_SITE_URL` _(e.g. `https://attendance-tracker-rho-one.vercel.app`)_

## Post-Deploy Checklist

- Verify your deployed domain is listed under **Firebase Console → Authentication → Settings → Authorized domains**.
- Deploy updated rules whenever `firestore.rules` changes: `firebase deploy --only firestore:rules`.
- Confirm `/s/<valid-share-id>` serves share OG tags with `X-Robots-Tag: noindex, nofollow`.
