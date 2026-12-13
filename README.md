# Attendance Tracker

Academic class schedule, target buffer planner, and four-season living-diorama UI built with React 18, Vite, and Firebase.

- **Live demo**: `TODO(owner): confirm deployed URL` (default configured origin: <https://attendance-tracker.vercel.app/>)
- **Screenshots**: `TODO(owner): add desktop and mobile screenshots`

## Features

- **Attendance & target math**: Track subject-wise attendance with custom per-subject minimum targets (`minPct`) and mid-term opening balances (`initialHeld` / `initialAttended`).
- **Weekly timetable & holidays**: Configure `1h–6h` class durations, auto-treat unscheduled weekdays and weekends as holidays, import `.ics` calendars, and snapshot conducted counts on logged days before schedule edits.
- **Overview & simulators**: `LightDial` ring, `AttBar` gauge vials, cumulative `Sparkline` trends, `BunkPips`, full-attendance streaks, one-tap today check-in, global/per-subject what-if simulators, and a multi-day leave planner.
- **Log & Reports**: Interactive calendar heatmap with a mobile bottom-sheet editor, monthly breakdowns, formula-safe CSV export, and print-ready `@media print` styling.
- **Backup, sharing & sync**: Multi-year management with archiving, JSON backup/restore, offline-queued Firestore persistence with 3-way merge, and structure-only `/s/:shareId` timetable sharing (QR code + OG metadata).
- **In-app reminders**: Notification centre, milestone celebrations, and browser alerts at your chosen evening hour. **Reminders only fire while the app is open — closed-app push notifications are not supported.**
- **Security & visual engine**: Firebase App Check (reCAPTCHA Enterprise), per-user Firestore rules, WCAG AA (`>= 4.5:1`) contrast across all themes, and a reactive 4-season canvas engine ([Scene Engine docs](docs/scene-engine.md)).

## Tech Stack

- **Frontend**: React 18, Vite 7, JavaScript/JSX, CSS custom properties (`OKLCH` sky interpolation)
- **Backend / Platform**: Firebase Authentication (Email/Password + Google), Cloud Firestore, Firebase App Check (reCAPTCHA Enterprise), Vercel serverless OG handler (`api/share-og.js`)
- **Testing & Quality**: Vitest + V8 coverage, `@firebase/rules-unit-testing`, Playwright, ESLint, Prettier

## Quick Start

```bash
npm ci
cp .env.example .env
npm run dev
```

Populate `.env` using a Firebase Web App ([Firebase setup guide](docs/firebase-setup.md)).

## Environment Variables

| Variable                             | Required    | Purpose                                                                        |
| :----------------------------------- | :---------- | :----------------------------------------------------------------------------- |
| `VITE_FIREBASE_API_KEY`              | Yes         | Firebase Web App API key                                                       |
| `VITE_FIREBASE_AUTH_DOMAIN`          | Yes         | Firebase Auth domain                                                           |
| `VITE_FIREBASE_PROJECT_ID`           | Yes         | Firebase project ID (also used by `api/share-og.js`)                           |
| `VITE_FIREBASE_STORAGE_BUCKET`       | Yes         | Firebase storage bucket                                                        |
| `VITE_FIREBASE_MESSAGING_SENDER_ID`  | Yes         | Firebase sender ID                                                             |
| `VITE_FIREBASE_APP_ID`               | Yes         | Firebase Web App ID                                                            |
| `VITE_SITE_URL`                      | Recommended | Canonical URL injected into HTML, `robots.txt`, `sitemap.xml`, and share links |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | Optional    | Enables Firebase App Check with reCAPTCHA Enterprise                           |
| `VITE_APPCHECK_DEBUG_TOKEN`          | Dev only    | Optional debug token (or `true`) for local Vite dev App Check                  |

Server-only optional variable for Vercel when Firestore App Check is enforced: `FIREBASE_SERVICE_ACCOUNT_JSON` (see [Deployment](docs/deployment.md)).

## Scripts

| Command                           | Description                                                              |
| :-------------------------------- | :----------------------------------------------------------------------- |
| `npm run dev`                     | Start Vite dev server                                                    |
| `npm run build`                   | Build production bundle into `dist/`                                     |
| `npm run preview`                 | Preview production `dist/` bundle                                        |
| `npm run lint`                    | Run ESLint across `src`, `api`, `scripts`, and `tests`                   |
| `npm run format` / `format:check` | Format or verify formatting with Prettier                                |
| `npm test` / `test:coverage`      | Run Vitest unit tests (with optional V8 coverage)                        |
| `npm run test:rules`              | Run Firestore security rules tests against the Firebase Emulator         |
| `npm run audit:contrast`          | Verify WCAG AA (`>= 4.5:1`) contrast across 32 season/tone/time matrices |
| `npm run test:ssr`                | Run Vite SSR smoke test across `App`, `Season`, and `WeatherFooter`      |
| `npm run test:e2e`                | Run Playwright smoke tests against built `dist/`                         |

## Project Structure

```text
├── api/          # Vercel serverless OG preview handler (share-og.js) & tests
├── docs/         # Architecture, Firebase setup, deployment, and scene engine docs
├── e2e/          # Playwright smoke tests
├── public/       # PWA manifest, service worker (sw.js), icons, robots.txt, sitemap.xml
├── scripts/      # WCAG AA contrast audit & Vite SSR smoke check
├── tests/        # Firestore security rules emulator tests
└── src/
    ├── domain/   # Pure attendance, events, ICS, share, and merge logic (no React/Firebase)
    ├── services/ # Firebase initialization, App Check, and Firestore/Auth persistence
    ├── hooks/    # Extracted sync, notifications, preferences, and media-query hooks
    ├── scene/    # Living-diorama engine (core/, components/, seasons/)
    ├── components/ # Reusable UI, modals, and Setup wizard steps
    ├── screens/  # Top-level screen views (Login, Overview, Log, Reports, Setup, SharePreview)
    └── styles/   # Ordered CSS partials preserving cascade order
```

## Testing

```bash
npm run lint
npm run format:check
npm test
npm run audit:contrast
npm run build
npm run test:ssr
npm run test:e2e
```

For Firestore rules tests (`npm run test:rules`), Java (`>= 21`) is required to run the local Firestore emulator.

## Deployment

- **Hosting**: Deployed on Vercel via `vercel.json` (`/s/:shareId` rewrites to `api/share-og.js`; `vite.config.js` rewrites default site URLs using `VITE_SITE_URL`). See [Deployment docs](docs/deployment.md).
- **Firestore rules**: Managed by [`firestore.rules`](firestore.rules) and [`firebase.json`](firebase.json) (`firebase deploy --only firestore:rules`). See [Firebase setup](docs/firebase-setup.md).

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## Security & Privacy

- Security rules live in [`firestore.rules`](firestore.rules) (per-user `users/{uid}` isolation plus structure-only immutable `shares/{shareId}` snapshots).
- Report vulnerabilities using [SECURITY.md](SECURITY.md). See [PRIVACY.md](PRIVACY.md) for the draft data-handling summary.

## License

MIT © 2026 Nakka Silvan Mohan. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
