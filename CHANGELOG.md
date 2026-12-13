# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Reauthentication and owned share-link cleanup (`deleteUserShares`) during account deletion.
- Optional OAuth2 service-account authentication in `api/share-og.js` when Firestore App Check enforcement is enabled.
- Extracted hooks (`useUserSync`, `usePreferences`, `useNotifications`), `TopHeader`, `ToastStack`, and split `UiBits`, `Setup` steps, `src/domain/`, `src/services/`, `src/scene/`, and ordered `src/styles/` partials.
- Extracted `scripts/contrast-audit.mjs` and `scripts/ssr-check.mjs` from CI workflow.
- Prettier, `.editorconfig`, `.nvmrc`, `engines`, Vitest V8 coverage, `firebase.json`, Firestore emulator rules tests, and Dependabot.
- Project documentation (`README.md`, `docs/*`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `PRIVACY.md` draft, `THIRD_PARTY_NOTICES.md`, GitHub templates).

### Changed

- Upgraded `firebase` (`^13.5.0`), `vite` (`^7.3.8`), `@vitejs/plugin-react` (`^5.2.0`), and `vitest` (`^4.1.12`) to resolve `npm audit` findings.
- Resolved all `react-hooks/exhaustive-deps` ESLint warnings.
- Required CI verification checks to pass before manual Vercel deployment in `.github/workflows/deploy.yml`.

## [1.0.0] - 2026-12-13

- Initial release with subject-wise attendance tracking, weekly timetable durations, holiday & `.ics` import, what-if & leave simulators, monthly reports & CSV export, structure-only share links with OG previews, in-app reminders, Firebase Auth/Firestore/App Check, and the 4-season living-diorama scene engine.
