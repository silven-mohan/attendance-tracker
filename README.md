# Attendance Tracker

**Know exactly how many classes you can miss—or attend to recover—across every subject, lab, and holiday.**

Attendance Tracker is a responsive academic attendance planner built with React 18, Vite, and Firebase. It adapts its sky and mountain landscape to the time of day and India's four seasons while keeping your numbers legible and offline-ready.

- **Live app**: <https://attendance-tracker-rho-one.vercel.app/>
- **Try without signing in**: Open the live app and click **Explore B.Tech CSE Sample Workspace →** to test every screen with sample subjects, labs, and records.

<p align="center">
  <img src="docs/screenshots/overview-desktop.png" alt="Attendance Tracker Overview in Winter Night theme" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/seasons-light-summer.png" alt="Attendance Tracker Overview in Summer Light Day theme" width="66%" />
  <img src="docs/screenshots/overview-mobile.png" alt="Attendance Tracker Overview on mobile" width="30%" />
</p>

---

## Documentation Index

- **[Complete Feature Guide](docs/features.md)** — Plain-English walkthrough of every screen, button, math rule, and simulator with screenshots.
- **[Events & Notifications Guide](docs/events.md)** — Every celebration, warning, recovery plan, bulk backfill summary, and daily foreground reminder explained in detail.
- **[Architecture](docs/architecture.md)** — App layers, pure domain modules, sync/merge design, lazy loading, and accessibility architecture.
- **[Scene Engine](docs/scene-engine.md)** — How the 4-season living sky, OKLCH palette blending, pointer interactions, and contrast checks work.
- **[Firebase Setup](docs/firebase-setup.md)** — Auth providers, Firestore security rules, App Check (reCAPTCHA Enterprise), and local emulator testing.
- **[Deployment](docs/deployment.md)** — Vercel hosting, `/s/:shareId` Open Graph preview function, and GitHub Actions CI/CD.

---

## Features at a Glance

### 1. Landing, Sign-In & Instant Demo Mode

![Landing and sign-in screen](docs/screenshots/landing-desktop.png)

- **Google & Email/Password Sign-In**: Sign in, create an account, or send a password-reset email directly from the login card.
- **In-App Browser Protection**: Warns you if opened inside an embedded social browser (like Instagram or WhatsApp) so Google sign-in popups don't break.
- **B.Tech CSE Sample Demo Mode**: Explore a full semester (7 subjects including 2 labs, scheduled hours, unmarked days, and recovery plans) locally without affecting any account.

### 2. Overview Dashboard & Subject Cards

- **Overall Dial (`LightDial`)**: Shows your live percentage, target threshold flag, green safe zone, and quick status (**On Track**, **Needs Focus**, **Target Unreachable**, or **Awaiting First Log**).
- **4 Key KPI Tiles**: **Attended**, **Held so far**, **Left in term**, and **Term total**.
- **Unmarked Past Days Banner**: Past unlogged school days are never assumed attended or missed. A warning banner links straight to the earliest unmarked date in **Log**.
- **Today's Classes One-Tap Check-In**: Mark today's scheduled subjects **✓ Present** or **✕ Absent** directly from Overview.
- **Subject Cards**: Filter by **All**, **Below target**, **Theory**, or **Laboratory** (with a clear empty state when all subjects are on target). Each card shows:
  - Course code & Theory/Lab badge, live `%`, `Attended/Held`, minimum target `%`, and remaining classes.
  - **Progress Bar (`AttBar`)** showing progress toward target, surplus, or shortfall.
  - **Trend Sparkline** and **Upcoming** buffer/recovery dot row (`BunkPips`).
  - Expandable drawer with **Recovery date estimate**, **Quick simulate (`+1 Attend` / `+1 Miss` / `Reset`)**, and **Open Log →**.

### 3. What-If Simulator & Multi-Day Leave Planner

![What-if simulator and leave planner](docs/screenshots/overview-tools-desktop.png)

- **Global What-If Simulator**: Step **Attend** or **Miss** up and down to preview how future classes shift your overall percentage and safe skip buffer.
- **Multi-Day Leave Planner**: Add future dates to preview how many scheduled classes you would miss and what every subject's projected percentage and spare buffer would become.

### 4. Log Calendar & Day Editor

<p align="center">
  <img src="docs/screenshots/log-desktop.png" alt="Log calendar and day editor on desktop" width="66%" />
  <img src="docs/screenshots/log-mobile.png" alt="Log day editor bottom sheet on mobile" width="30%" />
</p>

- **Color-Coded Calendar Heatmap**: Shows **Logged** (shaded by attendance ratio), **Needs log** (red ring), **Holiday / Off**, **Today**, and scheduled subject dots.
- **Recent Activity List**: Quick access to the last 14 active/holiday dates in the selected month.
- **Day Editor**: Switch between **Regular day**, **Holiday**, and **Working day** (for makeup classes on off days), adjust **Held** and **Attended** hours, tap **✓ Full** or **✕ 0**, add extra classes (`+ Add extra class / hour…`), tap **All attended** (with sparkles), **Save day** (with 1-click **Undo**), or **Clear**.
- **Schedule Snapshot Protection**: Saving a day locks in that day's held counts (`condSnapshot`) so future timetable edits never rewrite past logs.

### 5. Reports, CSV Export & Recovery Planner

![Monthly and full-term reports](docs/screenshots/reports-desktop.png)

- **All Term or Monthly Scope**: Switch between full-term stats and any individual month.
- **Subject Breakdown Table**: Responsive 7-column table on desktop/tablet and stacked subject cards on mobile, plus KPI chips (**Held**, **Attended**, **Rate**, **On target**).
- **Recovery Planner (Full Term)**: Lists exact consecutive classes needed and the calendar date each below-target subject recovers (or explains when a target is out of reach).
- **CSV Export & Print/PDF**: Formula-injection-safe `.csv` download, clean `@media print` styling, and **Preview summary alert**.

### 6. 4-Step Academic Setup Wizard

![Academic Setup Wizard](docs/screenshots/setup-wizard-desktop.png)

1. **01 Term dates**: Name, default target (`1%–100%`), start/end dates, plus Archive/Delete controls when editing.
2. **02 Subjects**: Add subjects, course codes, Theory/Lab types, custom per-subject minimum `%`, and mid-term **Prior attended / held** opening balances.
3. **03 Schedule**: Assign `1 hr–6 hr` durations per weekday (`Sun–Sat`); unscheduled weekdays automatically act as holidays.
4. **04 Holidays**: Add custom holidays, one-click national holidays, or import any `.ics` calendar file.

### 7. Timetable Sharing (`/s/<shareId>`), Settings & Offline PWA

<p align="center">
  <img src="docs/screenshots/share-modal.png" alt="Share academic structure modal" width="49%" />
  <img src="docs/screenshots/settings-modal-desktop.png" alt="Settings and account modal" width="49%" />
</p>

- **Structure-Only Share Links & QR Codes**: Share term dates, subjects, timetable, and holidays via link or QR code without exposing personal logs, balances, or email. Links render Open Graph previews (`api/share-og.js`) and let classmates import & customize the year.
- **Settings & Account**: Switch academic years, launch/exit Demo Mode, change **Surface theme** (`Auto` / `Light` / `Dark`), **Season diorama** (`Auto` / `Summer` / `Monsoon` / `Autumn` / `Winter`), and **Visual effects** (`Full` / `Lite` / `Off`), set your **Daily reminder hour** (`17:00–21:00`), mute celebrations, **Download/Restore JSON backups**, send password resets, or delete your account cleanly.
- **Offline Sync & 3-Way Merge**: Edits save offline via IndexedDB (`persistentLocalCache`) and merge automatically across devices when back online.

---

## Events & Notifications Summary

![Notification centre modal](docs/screenshots/notifications-modal.png)

The app tracks **14 automatic events** plus **3 instant UI action toasts** (see the full **[Events & Notifications Guide](docs/events.md)** for exact triggers and keys):

- **On Save (`evaluateSaveEvents`)**: `first_class` (confetti), `target_reached` per subject & overall (confetti), `streak_milestone` at `5 / 10 / 25 / 50` days, `perfect_week`, `below_target`, `recovery_plan` (with expected date), `low_buffer` (`<= 2` spare), `unreachable`, and `backfill_summary` (collapses rapid multi-day backfills without confetti spam).
- **While App Is Open or Scheduled Daily via GitHub Actions (`evaluateDailyChecks` + [`scripts/send-notifications.mjs`](scripts/send-notifications.mjs))**: `daily_checkin` ("How was today?"), `tomorrow_tip` (evening warning before risky classes tomorrow), `unmarked_days` (once-daily reminder linking to the earliest unmarked date), `recovery_plan` & `low_buffer` alerts, and `monthly_report` ("Month report is ready").
- **Instant Action Toasts**: **Saved / Cleared day** (with 1-click **Undo**), **Preview summary alert**, and **Backup restored**.

> **Background Push:** Enabling push alerts in **Settings** registers your browser/PWA service worker for scheduled daily Web Push notifications at `18:30 IST` (`13:00 UTC`) via GitHub Actions, even when the app is closed. See [Deployment](docs/deployment.md) for VAPID secret setup.

---

## Tech Stack

- **Frontend**: React 18, Vite 7, JavaScript/JSX, semantic CSS custom properties with OKLCH palette interpolation
- **Backend / Platform**: Firebase Authentication (Email/Password + Google), Cloud Firestore (`persistentLocalCache`), Firebase App Check (reCAPTCHA Enterprise), Vercel serverless OG handler (`api/share-og.js`)
- **Testing & Quality**: Vitest + V8 coverage, `@firebase/rules-unit-testing`, Playwright, ESLint, Prettier, WCAG AA contrast audit, Vite SSR smoke check

---

## Quick Start

```bash
npm ci
cp .env.example .env
npm run dev
```

Fill in `.env` from your Firebase Web App ([Firebase setup guide](docs/firebase-setup.md)).

---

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
| `VITE_VAPID_PUBLIC_KEY`              | Optional    | Public VAPID key enabling background Web Push subscriptions                    |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | Optional    | Enables Firebase App Check with reCAPTCHA Enterprise                           |
| `VITE_APPCHECK_DEBUG_TOKEN`          | Dev only    | Optional debug token (or `true`) for local Vite dev App Check                  |

Server-only optional variable for Vercel when Firestore App Check enforcement is enabled: `FIREBASE_SERVICE_ACCOUNT_JSON` (see [Deployment](docs/deployment.md)).

---

## Scripts

| Command                           | Description                                                              |
| :-------------------------------- | :----------------------------------------------------------------------- |
| `npm run dev`                     | Start Vite dev server (`http://localhost:5173`)                          |
| `npm run build`                   | Build production bundle into `dist/`                                     |
| `npm run preview`                 | Preview production `dist/` bundle                                        |
| `npm run lint`                    | Run ESLint across `src`, `api`, `scripts`, and `tests`                   |
| `npm run format` / `format:check` | Format or verify formatting with Prettier                                |
| `npm test` / `test:coverage`      | Run Vitest unit tests (with optional V8 coverage)                        |
| `npm run test:rules`              | Run Firestore security rules tests against the Firebase Emulator         |
| `npm run audit:contrast`          | Verify WCAG AA (`>= 4.5:1`) contrast across 32 season/tone/time matrices |
| `npm run test:ssr`                | Run Vite SSR smoke test across `App`, `Season`, and `WeatherFooter`      |
| `npm run test:e2e`                | Run Playwright smoke tests against built `dist/`                         |

---

## Project Structure

```text
├── api/            # Vercel serverless OG preview handler (share-og.js) & tests
├── docs/           # Feature guide, events reference, architecture, setup, screenshots
├── e2e/            # Playwright smoke tests
├── public/         # PWA manifest, service worker (sw.js), icons, robots.txt, sitemap.xml
├── scripts/        # WCAG AA contrast audit & Vite SSR smoke check
├── tests/          # Firestore security rules emulator tests
└── src/
    ├── domain/     # Pure attendance, events, recovery, ICS, share, and merge logic
    ├── services/   # Firebase initialization, App Check, and Firestore/Auth persistence
    ├── hooks/      # Sync, notifications, preferences, focus trap, and media-query hooks
    ├── scene/      # 4-season living-diorama engine (core/, components/, seasons/)
    ├── components/ # Reusable UI, accessible modals, and Setup wizard steps
    ├── screens/    # Login, Overview, Log, Reports, Setup, and SharePreview
    └── styles/     # Ordered CSS partials preserving cascade & design tokens
```

---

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

---

## Deployment

- **Hosting**: Deployed on Vercel via [`vercel.json`](vercel.json) (`/s/:shareId` rewrites to `api/share-og.js`). See [Deployment docs](docs/deployment.md).
- **Firestore rules**: Managed by [`firestore.rules`](firestore.rules) and [`firebase.json`](firebase.json) (`firebase deploy --only firestore:rules`). See [Firebase setup](docs/firebase-setup.md).

---

## Contributing, Security & Privacy

- Contributions are welcome—read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Report vulnerabilities using [SECURITY.md](SECURITY.md). Review data handling in [PRIVACY.md](PRIVACY.md).

## License

MIT © 2026 Nakka Silvan Mohan. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
