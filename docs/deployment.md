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

## Post-Deploy Checklist

- Verify your deployed domain is listed under **Firebase Console → Authentication → Settings → Authorized domains**.
- Deploy updated rules whenever `firestore.rules` changes: `firebase deploy --only firestore:rules`.
- Confirm `/s/<valid-share-id>` serves share OG tags with `X-Robots-Tag: noindex, nofollow`.
