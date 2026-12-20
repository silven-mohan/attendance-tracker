# Architecture

Attendance Tracker is a client-rendered React 18 Single Page Application (SPA) backed by Firebase Authentication and Cloud Firestore, paired with one Vercel serverless endpoint ([`api/share-og.js`](../api/share-og.js)) that renders Open Graph link previews for `/s/:shareId` routes.

## High-Level Diagram

```mermaid
flowchart LR
  Main["src/main.jsx"] --> App["src/App.jsx"]
  App --> Hooks["src/hooks/\n(useUserSync, usePreferences, useNotifications, useDialogFocusTrap)"]
  Hooks --> Services["src/services/\n(firebase.js, persistence.js)"]
  Hooks --> Domain["src/domain/\n(calc, events, recovery, ics, share, merge)"]
  App --> Screens["src/screens/\n(Login, Overview, Log, Reports, SharePreview)"]
  App -. "React.lazy" .-> LazyUI["Lazy Setup & Modals\n(Setup, SettingsModal, ShareModal, NotificationCenter)"]
  App -. "requestIdleCallback + React.lazy" .-> Season["src/scene/core/Season.jsx & WeatherFooter.jsx"]
  Season --> SceneSub["src/scene/{core,components,seasons}/"]
  Vercel["vercel.json /s/:shareId"] --> OG["api/share-og.js"]
```

---

## Application Layers

### 1. Pure Domain Logic (`src/domain/`)

Zero React or Firebase dependencies—100% unit-tested with Vitest:

- `dates.js`: ISO date parsing (`iso`, `parse`), calendar iteration (`days`), schedule helpers (`scheduleSid`, `scheduleHours`, `scheduledForDay`), and `conducted` class counting (accounting for holidays, working days, and saved `condSnapshot` overrides).
- `stats.js`: `tally`, `stats`, `unmarkedDays`, `sanitizeRecord`, `snapshotRecord`, `migrateRecordsBeforeScheduleEdit`, `subjectSparklines`, `daySummary`, and `attendanceStreak`.
- `simulate.js`: `overallSummary`, `simulateSubject`, and `simulateLeavePlan`.
- `events.js` & `recovery.js`: `evaluateSaveEvents`, `evaluateDailyChecks`, `computeRecoveryPlan`, `isPerfectWeek`, and `STREAK_MILESTONES`. See [Events & Notifications Guide](events.md).
- `ics.js`: `parseIcsEvents` (line unfolding, all-day `DTEND` handling, 60-day span cap).
- `share.js`: `SHARE_SCHEMA_VERSION` (`1`), `generateShareId`, `isValidShareId`, `extractShareRoute`, `buildShareSnapshot`, `buildImportedYear`, `encodeInlineShare`, `decodeInlineShare`, `inlineShareUrlFor`, `isInAppBrowser`, and `shareUrlFor`.
- `merge.js`: `mergeUserData` (3-way merge across concurrent devices, including per-endpoint `pushSubscriptions` merging), `validateBackupPayload`, and `csvCell` (CSV formula-injection neutralization).
- `theme.js`: `seasonFor`, `timeOfDay`, `SEASONS`, `COLORS`, `SEASON_COLORS`, and `subjectColor`.
- `sampleData.js`: Deterministic B.Tech CSE Semester 4 workspace (`buildSampleWorkspace`) used for Demo Mode.
- `classLog.js`: `baseScheduledHoursForSubject`, `summarizeClassSubjects`, and `applyClassPercentages` (distributes entered class percentages across active days in a date range).
- `calc.js`: Barrel module re-exporting `dates`, `stats`, `simulate`, `merge`, `theme`, and `classLog`.

### 2. Services (`src/services/`)

- `authHelpers.js`: Email verification detection (`requiresEmailVerification`), redirect-aware Firebase Auth email helper (`sendWithOptionalRedirect`), and user-friendly auth error mapping (`formatAuthError`).
- `firebase.js`: Initializes the Firebase App (guarding HMR/SSR duplicates), optional App Check (`ReCaptchaEnterpriseProvider`), Auth (`auth`, `google`), and Firestore with multi-tab `persistentLocalCache`.
- `persistence.js`: User document CRUD (`load`, `subscribeUser`, `save` with transactional 3-way merge and offline queue fallback), share CRUD (`createShare`, `getShare`, `listMyShares`, `deleteShare`, `deleteUserShares`), and `deleteAccountCompletely` (reauthenticates first, stops pending saves, deletes owned shares and `users/{uid}`, then deletes the Auth account).
- `push.js`: Browser Web Push subscription lifecycle (`ensurePushSubscription`, `unsubscribeCurrentPush`, `getActivePushEndpoint`, `getBrowserTimezone`) using `VITE_VAPID_PUBLIC_KEY`.

### 3. React Hooks (`src/hooks/`)

- `useUserSync.js`: Auth listener, initial doc load, real-time `onSnapshot` sync, 600ms debounced save, `offline`/`online`/`pagehide` flushing, and account-deletion preparation.
- `usePreferences.js`: Season, surface tone (`auto`/`dark`/`light`), visual effects mode (`full`/`lite`/`off`), `document.title`, and desktop card pointer spotlight (`--mx`, `--my`, `--mx-n`, `--my-n`).
- `useNotifications.js`: Toast stack, assertive screen-reader live region, confetti trigger key, event recording (`prefs.notifications` capped at 30), Web Push subscription sync (`prefs.pushSubscriptions`, `prefs.timezone`), and the 60-second foreground interval for daily reminders and monthly report notices.
- `useDialogFocusTrap.js`: WCAG 2.2 AA modal focus trap—moves initial focus inside the dialog, wraps `Tab`/`Shift+Tab`, sets `inert` on background shell siblings, closes on `Escape`, and restores focus to the triggering element after clearing `inert`.
- `useMediaQuery.js`: Responsive viewport hook (`useMediaQuery`) and offscreen `IntersectionObserver` pause hook (`useInViewPause` for `LightDial` and `Login` preview).

### 4. UI, Code Splitting & CSS (`src/components/`, `src/screens/`, `src/styles/`)

- **Lazy Loading & Non-Blocking Mount**: `Setup`, `SettingsModal`, `ShareModal`, and `NotificationCenter` are loaded via `React.lazy`. `Season` and `WeatherFooter` are lazy-loaded after first paint via `requestIdleCallback` (`200ms` timeout fallback) while CSS sky gradients render immediately on frame 1.
- **Accessible Primitives (`src/components/ui/Primitives.jsx`)**: `Dialog` (sticky header + scrollable body + `useDialogFocusTrap`), `StatusBadge`, and `EmptyState`.
- **CSS Architecture (`src/styles/index.css`)**: Imports 21 ordered CSS partials—`tokens.css` defines design tokens, semantic surfaces (`--surface-modal`, `--surface-sticky`, `--backdrop-scrim`), WCAG AA badge tokens, touch minimums (`44px`), and motion timings, followed by layout, screen, print, tablet (`<= 960px`/`<= 900px`/`<= 820px`), and mobile (`<= 767px`/`<= 480px`/`<= 400px`) overrides.

### 5. PWA, Scheduled Push & Serverless (`public/sw.js`, `scripts/send-notifications.mjs`, `api/share-og.js`)

- `public/sw.js` caches the app shell (`att-shell-v2`) and static assets (bypassing `/api/*` and `/s/*` navigation caching), handles background `push` payloads, and deep-links `notificationclick` directly to the target tab and date (`/?tab=log&date=...`).
- `scripts/send-notifications.mjs` runs via [`.github/workflows/notifications.yml`](../.github/workflows/notifications.yml) daily at `13:00 UTC` (`18:30 IST`), reads opted-in `users/{uid}` documents via Firestore REST + OAuth2 (`FIREBASE_SERVICE_ACCOUNT_JSON`), sends Web Push notifications via `web-push` + VAPID keys, patches `prefs` (`updateMask.fieldPaths=prefs`), and prunes `404`/`410` expired endpoints.
- `api/share-og.js` fetches non-personal share structure metadata from Firestore REST (using optional `FIREBASE_SERVICE_ACCOUNT_JSON` OAuth2 Bearer auth if App Check is enforced) and injects `noindex, nofollow` Open Graph tags into `dist/index.html`.
