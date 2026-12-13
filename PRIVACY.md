# Privacy Notice (Draft)

> **DRAFT — `@silven_mohan`: Review with the project owner and legal counsel, and populate operator identity/contact details before publishing.**

This document describes what data Attendance Tracker processes based directly on the current source code.

## 1. Operator & Contact

- **Operator / Controller**: `@silven_mohan`
- **Contact**: `silven667@gmail.com`

## 2. Data Stored & Processed

1. **Account Data (Firebase Authentication)**:
   - Email address, Firebase `uid`, and authentication provider metadata (Email/Password or Google OAuth) used to sign in, send password-reset emails, and reauthenticate prior to account deletion.
2. **Attendance & Preferences Data (Cloud Firestore `users/{uid}`)**:
   - Academic year configurations (names, start/end dates, target percentages, subjects, opening balances, weekly schedules, holidays), daily attendance logs (`records`), and UI preferences (`season`, `tone`, `effects`, `reminderHour`, `timezone`, `muteCelebrations`, `pushEnabled`, optional Web Push `pushSubscriptions`, in-app `notifications`, `shownEvents`, `reported`, `lastPrompt`).
   - Protected by [`firestore.rules`](firestore.rules) so only the signed-in owner (`request.auth.uid == uid`) can read or write their document.
   - When you opt in to push notifications, a scheduled GitHub Actions workflow reads opted-in `users/{uid}` documents via a Firebase service account to deliver Web Push alerts and remove expired endpoints (`404`/`410`).
3. **Browser Local Storage & Offline Cache**:
   - Firestore multi-tab `persistentLocalCache` (IndexedDB) caches your workspace locally for offline use and syncs when online.
   - `localStorage` stores `att-effects` (selected visual effects mode).
   - `sessionStorage` temporarily stores `att-pending-share` (pending `/s/:shareId` ID across sign-in redirects).
   - The PWA service worker ([`public/sw.js`](public/sw.js)) caches static shell assets locally.
4. **Shared Timetable Links (Cloud Firestore `shares/{shareId}`)**:
   - Creating a share link writes an immutable snapshot (`schemaVersion`, `ownerUid`, `createdAt`, `year`) containing only year name, term dates, target %, subject names/colors/min %, weekly schedule, and holidays.
   - Share snapshots **exclude** attendance records, opening balances, emails, display names, and preferences.
   - Anyone with the 22-character share URL can view and import that timetable structure, and `/api/share-og` reads non-personal summary metadata (`name`, dates, target %, subject count, holiday count) to render link previews with `noindex, nofollow`.
5. **Security & Abuse Prevention (Google reCAPTCHA Enterprise / Firebase App Check)**:
   - When `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` is configured, Firebase App Check loads Google reCAPTCHA Enterprise to verify client requests to Firebase Auth and Firestore.

## 3. Data Export & Deletion

- **Export**: Users can export monthly CSV reports and full JSON backups (`Settings → Download JSON backup`) at any time.
- **Deletion**: Users can delete individual share links, individual academic years, or their entire account (`Settings → Delete account`). Account deletion reauthenticates the user, deletes all `shares` documents owned by `uid`, deletes `users/{uid}`, and deletes the Firebase Auth account.
- **Retention**: Account, attendance, and share-link data are retained until you delete them in the app (`Settings → Delete account` or deleting individual years/shares). Browser-cached data remains on your device until you clear site data. Hosting and authentication providers (Vercel and Google Firebase) are used with default project settings (no custom Firestore backups or external log drains configured) and may temporarily retain standard operational logs according to their platform retention policies.
