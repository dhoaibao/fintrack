# Phase 4: Open to other users

Status: draft

## Goal

Make FinTrack safe and convenient enough for other people to sign up and use daily: import history from bank statements, install it on a phone like an app, export and delete their own data, have a privacy policy, and have monitoring that detects incidents before users do.

References:

- Design: S08, S03 (statement import), F05.
- Architecture: [architecture.md](architecture.md).
- Start condition: phase 3 is `implemented`.

## Requirements

### 1. Statement import

- Accept CSV and XLSX, up to 10 MB.
- **First supported bank:** decide before starting (open decision). Each source has a built-in column mapping.
- **Unknown source:** the user maps the columns (date, description, amount, money direction); the mapping is saved for next time.
- **Preview:**
  - Shown before importing.
  - Mark rows that duplicate existing transactions (same wallet, same date, same amount, similar description).
  - Skip duplicate rows by default.
- **Auto-categorization:** through `merchant_rules`, then the rule engine, then the AI if the user enables it.
- **After importing:**
  - Transactions get the source `import`.
  - The whole import batch can be undone.

### 2. PWA

- Installable to the home screen on Android and iOS; has an icon, splash screen, and theme color from the tokens.
- **When offline:**
  - The most recent data can be viewed.
  - New transactions are queued and sent automatically when the connection returns.
  - An offline status notice is shown.

### 3. Account and data

- Google sign-in (Better Auth).
- **Self-service data export:** all data, as CSV and JSON.
- **Account deletion:**
  - Has a confirmation step.
  - Data is permanently deleted after 30 days.
  - The account can be restored within those 30 days.
- Change password; view and sign out other sessions.
- Write `audit_logs` for: password change, adding or removing an AI key, data export, account deletion.

### 4. Legal

- Privacy Policy and Terms of Use pages in Vietnamese, shown at sign-up.
- State clearly where data is stored, who can see it, and that AI keys are encrypted and used only on the server.

### 5. Operations

- **Monitoring:**
  - Sentry or GlitchTip captures frontend and backend errors.
  - Uptime Kuma checks `/api/health` every minute and alerts through Telegram.
- **Logs:** JSON, containing no money amounts, quick-add input text, or keys.
- **Rate limiting:** on sign-up, sign-in, forgot password, statement import, and AI parsing.
- **Backup:** run a test restore monthly and record the result in `docs/runbooks/restore-backup.md`.
- **Runbooks:**
  - `docs/runbooks/respond-incident.md`.
  - `docs/runbooks/rotate-encryption-key.md`.

## Acceptance criteria

- **AC-1:** 5 trial users use the app for 1 month with no data loss and no data leaking between workspaces.
- **AC-2:** Importing the same statement file twice creates no duplicate transactions.
- **AC-3:** While offline, the PWA can add transactions and syncs them automatically when the connection returns (e2e test).
- **AC-4:** An exported JSON file can be imported into an empty account with no wallet balance discrepancies.
- **AC-5:** 30 days after account deletion, no rows from that workspace remain in the database (job test).
- **AC-6:** The latest backup has been test-restored to a temporary environment and the row counts match.
- **AC-7:** After rotating the master encryption key by the runbook, all AI keys still work.

## Out of scope

- Automatic bank sync (open banking).
- Billing and paid plans.
- Native iOS/Android apps.
