# Architecture

Attendance Tracker is a client-rendered React 18 SPA backed by Firebase Authentication and Cloud Firestore, with one Vercel serverless endpoint ([`api/share-og.js`](../api/share-og.js)) for `/s/:shareId` Open Graph previews.

## High-Level Diagram

```mermaid
flowchart LR
  Main["src/main.jsx"] --> App["src/App.jsx"]
  App --> Hooks["src/hooks/\n(useUserSync, usePreferences, useNotifications)"]
  Hooks --> Services["src/services/\n(firebase.js, persistence.js)"]
  Hooks --> Domain["src/domain/\n(calc, events, ics, share, merge)"]
  App --> Screens["src/screens/\n(Login, Overview, Log, Reports, Setup, SharePreview)"]
  App -. lazy .-> Season["src/scene/core/Season.jsx"]
  App -. lazy .-> Footer["src/scene/core/WeatherFooter.jsx"]
  Season --> SceneSub["src/scene/{core,components,seasons}/"]
  Vercel["vercel.json /s/:shareId"] --> OG["api/share-og.js"]
```

## Layers

1. **Domain (`src/domain/`)**: Pure JavaScript modules with zero React or Firebase dependencies:
   - `dates.js`: Date parsing (`iso`, `parse`), calendar range (`days`), schedule entry helpers (`scheduleSid`, `scheduleHours`, `scheduledForDay`), and `conducted` class counting.
   - `stats.js`: `tally`, `stats`, `unmarkedDays`, `sanitizeRecord`, `snapshotRecord`, `migrateRecordsBeforeScheduleEdit`, `subjectSparklines`, `daySummary`, and `attendanceStreak`.
   - `simulate.js`: `overallSummary`, `simulateSubject`, and `simulateLeavePlan`.
   - `merge.js`: `mergeUserData` (3-way merge across concurrent devices), `validateBackupPayload`, and `csvCell` (CSV formula neutralization).
   - `events.js` & `recovery.js`: `evaluateSaveEvents`, `evaluateDailyChecks`, `computeRecoveryPlan`, and `isPerfectWeek`.
   - `ics.js`: `parseIcsEvents` (unfolding, all-day `DTEND` handling, 60-day span cap).
   - `share.js`: `SHARE_SCHEMA_VERSION` (`1`), `generateShareId`, `isValidShareId`, `extractShareRoute`, `buildShareSnapshot`, `buildImportedYear`, `isInAppBrowser`, and `shareUrlFor`.
   - `theme.js`: `seasonFor`, `timeOfDay`, `SEASONS`, `COLORS`, `SEASON_COLORS`, `subjectColor`.
   - `calc.js`: Barrel re-exporting `dates`, `stats`, `simulate`, `merge`, and `theme`.

2. **Services (`src/services/`)**:
   - `firebase.js`: Initializes the Firebase App (guarding HMR/SSR duplicates), optional App Check (`ReCaptchaEnterpriseProvider`), Auth (`auth`, `google`), and Firestore with multi-tab `persistentLocalCache`.
   - `persistence.js`: Document CRUD (`load`, `subscribeUser`, `save` with transactional 3-way merge and offline queue fallback), share CRUD (`createShare`, `getShare`, `listMyShares`, `deleteShare`, `deleteUserShares`), and `deleteAccountCompletely` (reauthenticates first, stops pending saves, deletes owned shares and `users/{uid}`, then deletes the Auth user).

3. **Hooks (`src/hooks/`)**:
   - `useUserSync.js`: Auth listener, initial doc load, real-time `onSnapshot` sync, 600ms debounced save, `offline`/`online`/`pagehide` flushing, and account-deletion preparation.
   - `usePreferences.js`: Season, surface tone (`auto`/`dark`/`light`), visual effects mode (`full`/`lite`/`off`), `document.title`, and desktop card pointer spotlight (`--mx`, `--my`, `--mx-n`, `--my-n`).
   - `useNotifications.js`: Toast queue, screen-reader assertive alerts, confetti trigger key, event recording (`prefs.notifications`, capped at 30), and the 60s foreground interval for daily reminders and monthly report alerts.
   - `useMediaQuery.js`: `useMediaQuery` and `useInViewPause` (`IntersectionObserver` setting `data-offscreen`).

4. **UI (`src/components/`, `src/screens/`, `src/styles/`)**:
   - `Season` and `WeatherFooter` are lazy-loaded via `React.lazy` in `App.jsx` and skipped completely when `effectsMode === 'off'`.
   - `src/styles/index.css` imports 20 ordered CSS partials preserving the exact cascade order.

5. **PWA & Serverless (`public/sw.js`, `api/share-og.js`)**:
   - `public/sw.js` caches the app shell (`att-shell-v1`) and static assets while bypassing `/api/*` and `/s/*` navigation caching.
   - `api/share-og.js` fetches non-personal share structure metadata from Firestore REST (using optional `FIREBASE_SERVICE_ACCOUNT_JSON` OAuth2 Bearer auth if App Check is enforced) and injects `noindex, nofollow` OG tags into `dist/index.html`.
