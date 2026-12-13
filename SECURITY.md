# Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Report security issues privately to `TODO(owner): add security contact email or GitHub Private Vulnerability Reporting link`. Include steps to reproduce, affected files, and potential impact.

## Supported Versions

Only the latest state of the `main` branch is supported with security updates.

## Security Architecture Notes

- **Firestore Isolation**: `users/{uid}` documents are readable and writable only by the authenticated owner (`request.auth.uid == uid`). See [`firestore.rules`](firestore.rules).
- **Structure-Only Share Links**: `shares/{shareId}` documents use a strict field whitelist (`name`, `start`, `end`, `target`, `subjects`, `schedule`, `holidays`) and never store attendance records, emails, or preferences. Share snapshots are immutable and deletable only by `ownerUid`.
- **App Check**: Client requests can be protected with Firebase App Check via `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. Debug tokens (`VITE_APPCHECK_DEBUG_TOKEN`) are active only in local Vite dev (`import.meta.env.DEV`).
- **Account Deletion**: Deleting an account reauthenticates the user first, removes all owned `shares` documents and `users/{uid}`, and deletes the Firebase Auth account.
- **CSV Export**: Exported CSV cells neutralize leading formula characters (`=`, `+`, `-`, `@`, tab, CR) via `csvCell` in [`src/domain/merge.js`](src/domain/merge.js).
