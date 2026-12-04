# ADR-009: Transactional email with Brevo

- Status: Accepted
- Date: 2026-11-27
- Supersedes: —

## Context

[The target architecture](../specs/architecture.md) left the transactional email service as an open decision, and [Phase 1](../specs/phase-1-foundation.md) originally specified email verification through Mailpit in local development.

When wiring Better Auth email verification into `apps/api`:

- Running a separate SMTP library and Mailpit container in development adds a second email transport that does not match production.
- The `@getbrevo/brevo` SDK (`6.2.0`) communicates over HTTPS with Brevo's API (`BrevoClient`) rather than SMTP.

## Decision

- **Brevo only:** Send transactional email through `@getbrevo/brevo` (`6.2.0`, `BrevoClient.transactionalEmails.sendTransacEmail`) behind the `EMAIL_SENDER` token (`EmailSender` interface) in `apps/api/src/notification/`.
- **Remove Mailpit from development:** Drop the `mailpit` service from `infra/docker-compose.dev.yml` and [the local dev runbook](../runbooks/run-local-dev.md). This supersedes the Mailpit requirement in [Phase 1](../specs/phase-1-foundation.md) and settles the open transactional email decision in [the target architecture](../specs/architecture.md).
- **Fail-fast API configuration:** `loadAuthEnv` requires `BETTER_AUTH_SECRET` (32+ chars), `BETTER_AUTH_URL` (http/https origin), `BREVO_API_KEY`, and `EMAIL_FROM` at HTTP API startup. `loadEnv` stays scoped to `DATABASE_URL` so the worker and migrator need no auth or email variables. The worker takes `BETTER_AUTH_URL` as an optional one, for the links of its email ([ADR-070](ADR-070-email-templates.md#links-from-the-worker)).
- **Test isolation:** Automated unit tests pass a fake `fetch` to `BrevoClient`, and integration tests spy on `BrevoEmailSender.prototype.send`. No test reaches `api.brevo.com`. The browser e2e (`pnpm test:e2e`) captures email through a test-only API entry ([ADR-011](ADR-011-e2e-email-capture.md)).
- **Safe failure and logging:** Verification-email send errors and post-signup bootstrap hook errors are logged with `describeForLog` (omitting addresses, tokens, and URLs) and never rethrown to fail sign-up; `GET /api/workspaces` lazily creates a missing personal workspace.
- **Rate-limit IP headers:** Better Auth reads `x-forwarded-for` for persisted `rate_limits` buckets; the production proxies ([ADR-014](ADR-014-production-deployment.md)) must strip and set `X-Forwarded-For` from the real client address so callers cannot spoof buckets.

## Consequences

- Running `pnpm dev` and manually testing email verification locally requires a real `BREVO_API_KEY` and verified `EMAIL_FROM` sender.
- There is only one transactional email implementation to maintain across development and production.
- Existing local Docker stacks that previously created `mailpit` will show an orphan-container warning on `docker compose up` until recreated with `--remove-orphans`.
