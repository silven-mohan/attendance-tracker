# Contributing to Attendance Tracker

Thank you for your interest in contributing!

## Development Setup

```bash
npm ci
cp .env.example .env
npm run dev
```

See [docs/firebase-setup.md](docs/firebase-setup.md) to configure a Firebase development project.

## Workflow & Conventions

1. Fork or branch from `main` (never push directly to `main`).
2. Keep changes focused and under ~300 lines per module where practical (data tables and canvas renderers excepted).
3. Put pure calculation/parsing logic in `src/domain/` with unit tests beside the module, and keep UI components in `src/components/` or `src/screens/`.
4. Do not alter Firestore document paths/shapes, `SHARE_SCHEMA_VERSION`, environment variable names, or CSS class names/cascade order without explicit agreement.
5. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `style:`, `test:`).

## Required Checks Before Opening a PR

```bash
npm run format:check
npm run lint
npm test
npm run audit:contrast
npm run build
npm run test:ssr
npm run test:e2e
```

If your change modifies `firestore.rules`, also run `npm run test:rules` (requires Java >= 21 for the Firestore Emulator).

## Code of Conduct

All participants are expected to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
