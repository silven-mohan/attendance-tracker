# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Scheduled GitHub Actions Web Push notifications ([`.github/workflows/notifications.yml`](.github/workflows/notifications.yml) + [`scripts/send-notifications.mjs`](scripts/send-notifications.mjs)), `push` / deep-link `notificationclick` support in `public/sw.js`, and device push subscription opt-in/opt-out in `Settings & Account`.
- Plain-English feature guide ([`docs/features.md`](docs/features.md)), complete events & notifications reference ([`docs/events.md`](docs/events.md)), and real desktop/mobile screenshots in [`docs/screenshots/`](docs/screenshots/).
- Accessible modal focus trap hook (`useDialogFocusTrap`) with `inert` background isolation, sticky modal headers, and `Escape` focus restoration.
- Design tokens (`--surface-modal`, `--surface-sticky`, `--backdrop-scrim`, `--badge-danger-*`, `--touch-min`, typography/spacing/motion tokens) in `src/styles/tokens.css`.

### Changed

- Consolidated the dual top header into a single compact header bar, moving duplicate `Season`, `Theme`, `Effects`, and `Reminders` controls exclusively into **Settings & Account**.
- Made modals, sticky Setup wizard footer, and mobile Log bottom sheet opaque (`--surface-modal` / `--surface-sticky` + `backdrop-filter: blur(12px)`) so background tables never bleed through.
- Fixed scroll-paused invisible Overview subject cards, `360px`/`320px` Log calendar overflow, `360px` Schedule chip wrapping, `att-bar-sm` focusable progressbar violations, missing form `id`/`name` attributes, `<form>` wrapping in `AuthForm`, and notification badge WCAG AA contrast (`>= 6.7:1`).
- Lazy-loaded `Setup`, `SettingsModal`, `ShareModal`, and `NotificationCenter` via `React.lazy`, and deferred `Season` and `WeatherFooter` hydration via `requestIdleCallback` after frame-1 CSS gradient paint.

### Prior Integration & Hardening

- Reauthentication and owned share-link cleanup (`deleteUserShares`) during account deletion.
- Optional OAuth2 service-account authentication in `api/share-og.js` when Firestore App Check enforcement is enabled.
- Extracted hooks (`useUserSync`, `usePreferences`, `useNotifications`), `TopHeader`, `ToastStack`, Setup steps, `src/domain/`, `src/services/`, `src/scene/`, and ordered `src/styles/` partials.
- Extracted `scripts/contrast-audit.mjs` and `scripts/ssr-check.mjs`, added Prettier, `.editorconfig`, `.nvmrc`, Vitest coverage, Firestore emulator rules tests, and Dependabot.

## [1.0.0] - 2026-12-13

- Initial release with subject-wise attendance tracking, weekly timetable durations, holiday & `.ics` import, what-if & leave simulators, monthly reports & CSV export, structure-only share links with OG previews, in-app reminders, Firebase Auth/Firestore/App Check, and the 4-season living-diorama scene engine.
