# ADR-102: `bun test` runs the tests

- Status: Accepted
- Date: 2026-12-23
- Supersedes: [ADR-001](ADR-001-tech-stack.md) (Vitest in its testing line; Playwright stands) and [ADR-101](ADR-101-bun-runtime.md) (its line on how the integration tests run, and on the unit tests staying on Node.js)

## Context

This is the third run of the [program record](../specs/bun-migration.md). The user approved it on 2026-12-23, after trials on a copy of the repository: the same counts passed, and 17 faults put into the code on purpose failed the same tests under `bun test` as under Vitest.

## Decision

- **`bun test` runs every suite but the browser tests,** with Bun 1.5.0. The test files keep importing from `'vitest'`, which `bun test` serves itself; its types come from `bun-types`. The `vitest` package, its config files, and SWC are gone.
- **The flags are in each package's `test` script:**
  - `TZ=Asia/Ho_Chi_Minh`, because `bun test` uses UTC otherwise, and a bug around local midnight would pass.
  - `--parallel`, so that each file starts clean and module mocks do not leak.
  - `--environment=jsdom` and a preload in `packages/ui`, `apps/web`, and `apps/admin`; `--timeout 15000` in the two apps.
  - `--tsconfig-override` in `apps/api`: Bun does not follow its `extends` to the decorator settings.
  - `apps/api/test/setup-env.ts` sets the variables of the tests, so that the shell's values do not win.
- **`bun test` has no global setup,** so `bun run test:integration` starts `test/integration/support/run-integration.ts`. It creates and migrates a database, runs the files one at a time, and drops the database after a pass, a failure, or an interrupt (SIGINT, SIGTERM, SIGHUP, or SIGQUIT). Nothing can catch SIGKILL. Turborepo does not pass SIGQUIT on: after Ctrl+\ on `bun run test:integration` the prompt returns, the tests go on, and the database is dropped when they end. Stop a run with Ctrl+C.
- **The three jsdom setups turn React's `act` warnings off.** Testing Library turns them on when `beforeAll` is a global, which Bun always provides; Vitest did not.

## Consequences

- `bun run test` took about 100 seconds instead of 150 on the development machine; the integration tests barely changed.
- The API's unit tests, the guard of [ADR-019](ADR-019-ai-provider-calls.md) among them, now run on the runtime of production.
- **A new Bun version also changes the test runner.** Run the tests with `node_modules/.bin/turbo run test --force` then, so that no cached result is replayed.
- Bun implements the Vitest API itself and not all of it: a helper that `bun-types/vitest` does not declare does not exist.
- A few `act(...)` lines still appear in the log of `apps/web`.
- `bun test` in a package folder runs without the flags above. Use `bun run test`.
