# ADR-022: The browser e2e runs beside `pnpm dev`

- Status: Accepted
- Date: 2026-11-29
- Supersedes: [ADR-011](ADR-011-e2e-email-capture.md) (the ports, how the test is run, and that `pnpm dev` must be stopped; the rest of ADR-011 stands)

## Context

[ADR-011](ADR-011-e2e-email-capture.md) ran the browser e2e on ports 3000 and 5173, so `pnpm dev` had to be stopped for every run. On 2026-11-29 the user asked to run it without stopping the app. Driving that app was not possible: it sends the verification email for real, so the test could not read its link, and it writes the development database. The user chose ports of the e2e's own.

## Decision

- **Ports:** the e2e API listens on 3100 and its web server on 5273, and it takes `[::1]` on both. The throwaway database, the email in memory, and the blocked `fetch` stay as ADR-011 describes. The test still never reuses a running server, and still asks port 3100 for the e2e-only email route before the browser sends anything.
- **One switch:** `FINTRACK_E2E=1`, which Playwright sets, makes `apps/web/vite.config.ts` use port 5273, pass `/api` on to port 3100, and keep a dependency cache of its own, `node_modules/.vite-e2e`. Without it, the config of `pnpm dev` is as before. One switch for both ports, so that no half of a setting leads the test's page to the API of `pnpm dev`.
- **Build output is shared.** `pnpm test:e2e`, like `pnpm test:integration` and `pnpm build`, writes the `dist` folders that a running `pnpm dev` uses. Its API and worker then start again, and an open page may reload. The sources are the same, so this is accepted.
- **Provider addresses in a test:** a call to an AI provider does not go through `fetch`, so the e2e API cannot block it. A browser test or a screenshot that parses while a profile is on, or tests a connection, uses `https://localhost` as the base URL. It can be saved, and a call to it ends as `refused_address` before a connection is opened. This relies on a machine that reads `/etc/hosts` before DNS.

## Consequences

- Cookies of `localhost` do not tell ports apart. The test has a browser profile of its own. A person who opens both apps in one browser signs out of one by signing in to the other.
- A program that uses port 3100 or 5273 makes the run fail.
- Two e2e runs at once are still not possible.
