# ADR-011: Test-only API entry for the browser e2e

- Status: Accepted
- Date: 2026-11-28
- Supersedes: —

## Context

AC-4 of [Phase 1](../specs/phase-1-foundation.md) needs a browser test that signs up, verifies the email, and then works with a transaction. Verification requires the link from the email, and [ADR-009](ADR-009-transactional-email-brevo.md) makes Brevo the only email transport. A test must not send real email or reach `api.brevo.com`.

An environment switch in the API that swaps or records outgoing email would put a way to read verification links into production code, one configuration mistake away from being active.

## Decision

- **A separate test entry:** `apps/e2e/src/api-server.ts` starts the built API with the same `createApp(AppModule)` as `src/main.ts`, then replaces `send` on the `EMAIL_SENDER` instance so that messages stay in memory. The API has no flag, setting, or code for this.
- **Reading the link:** the entry serves `GET /__e2e/emails?to=<address>`, outside the `/api` prefix, so the web dev proxy does not forward it. It listens on loopback only.
- **Both loopback addresses:** the browser and the web proxy use `localhost`, which can mean `127.0.0.1` or `::1`, while the servers listen on `127.0.0.1`. The entry also takes `[::1]` on ports 3000 and 5173 and passes those connections on to `127.0.0.1`. If another program holds one of them, the run fails.
- **Which server answers:** Playwright takes any answer on a port as "ready", including one from a program that took the port while the entry was starting. Before the browser sends anything, the test asks port 3000 for the e2e-only email route and fails unless an e2e API answers, so sign-up data and verification links do not reach a development API or another program that lacks that route. This check does not cover port 5173: a program that takes it during startup can still serve the browser, and would receive the test's made-up sign-up data.
- **Isolation:** the entry refuses to start when `NODE_ENV` is `production` or when `DATABASE_URL` does not point to a loopback host. It replaces the global `fetch` with one that always fails. It removes every inherited `BETTER_AUTH_*` and `AUTH_*` variable, sets all auth and email settings itself, and signs with a random key made for the run, so no key or API key from the shell is used. It creates a `fintrack_e2e_<random>` database, migrates it, and drops it on shutdown; the database in `DATABASE_URL` is only used to connect.
- **Packaging:** the entry lives in the private `@fintrack/e2e` package, outside `apps/api`, so the API build does not contain it. The package has no `build` or `test` script, so `pnpm build` and `pnpm test` never run the browser test.
- **Running:** `pnpm test:e2e` starts this API and the Vite dev server on their usual ports, 3000 and 5173, and never reuses a running server. It drives the installed Google Chrome through Playwright, so no browser is downloaded.

This adds a third form of test isolation to the two in ADR-009. Brevo remains the only email transport of every process that runs the application.

## Consequences

- The e2e does not run `src/main.ts` and does not exercise Brevo. Brevo delivery is still checked by hand ([runbook](../runbooks/run-local-dev.md#verify)), and the sender's request has unit tests.
- A change to how `createAuth` obtains its email sender, such as binding `send` once at startup, would bypass the capture. The test would then fail instead of sending email, because the sender cannot reach the network.
- `pnpm dev` must be stopped while the e2e runs.
- A machine that runs the e2e needs Google Chrome, and its version is not pinned by the repository.
- An interrupted run can leave a `fintrack_e2e_` database behind. So can a startup that hangs: shutdown waits for the startup to finish before it drops the database, and Playwright kills the process after 10 seconds.
- Do not run two e2e runs at once. The route check cannot tell two e2e APIs apart: if a second run takes port 3000 while the first is starting, the first run can drive the second run's API, whose database is also a throwaway one.
