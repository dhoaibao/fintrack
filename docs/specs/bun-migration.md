# Migration from pnpm to Bun

- Status: implemented
- Date: 2026-12-22, last changed 2026-12-23

All three runs are done in the repository. The first two are deployed.

## Goal

Bun 1.5.0 replaces pnpm, then Node.js as the runtime of the backend, then Vitest.

## Runs

| Run | Goal | State |
| --- | --- | --- |
| 1. `bun-package-manager` | Bun is the package manager, the workspace tool, and the script runner. Node.js 24, Vitest, and Turborepo stay. | Done: [ADR-100](../decisions/ADR-100-bun-package-manager.md) |
| 2. `bun-runtime` | The API, the worker, and the migrator run on Bun in development and in production. | Done and deployed: [ADR-101](../decisions/ADR-101-bun-runtime.md) |
| 3. `bun-test` | The Vitest suites move to `bun test`. | Done: [ADR-102](../decisions/ADR-102-bun-test.md) |

Run 2 comes before run 3, so that the tests move last, onto the runtime that production uses. Neither needs the other.

## Run 2: the backend on Bun

Done on 2026-12-23; [ADR-101](../decisions/ADR-101-bun-runtime.md) records the runtime, the rollback, and what differs from Node.js. It was deployed on 2026-12-23, and the user tested it and reported no failure.

**What the trials showed** (Bun 1.5.0, before the change)

- Bun expands `$` in a `.env` value, also inside single quotes. Whether it loads `.env` by itself was not tried; the scripts name the file.
- The API's tests, the guard on provider addresses, sessions, password hashes, stored provider keys, shutdown, and locale output behaved as on Node.js.
- `bun --watch` restarts after `tsc --watch`, without running the shutdown hooks.
- Idle memory was about 80 MiB for the API and 60 MiB for the worker, against about 220 and 235 MiB on Node.js.

## Run 3: the tests on `bun test`

Done on 2026-12-23; [ADR-102](../decisions/ADR-102-bun-test.md) records the flags, the integration launcher, and what differs from Vitest. The browser tests stay on Playwright. Vite and Playwright still run on Node.js, which was never part of this program.

**What the trials showed** (Bun 1.5.0, before the change)

- The same counts passed: shared 823, ui 769, web 1302, admin 66, api 628, eval 111, and 468 integration tests.
- Module mocks, fake timers, stubbed globals and variables, and jsdom 31 behaved as under Vitest.
- 17 faults put into the code on purpose failed the same tests in both runners.
- `bun run test` went from about 150 to 100 seconds; `apps/web` alone from about 120 to 65.

## What run 1 taught

- **Run the browser tests while no other Docker project starts or stops containers.** Each start changes the network interfaces, Chrome aborts its requests with `ERR_NETWORK_CHANGED`, and other tests fail each time. Three full runs failed before a quiet one passed 55 of 55.
- `bun run --filter` gives the script no terminal, so a script that asks a question fails there. `bun run --cwd <folder> <script>` gives it one.
- `--omit=peer` keeps test tools out of the API image, but a peer that is needed at run time has to be a direct dependency.
- Not checked in run 1: the images on arm64, the build on GitHub Actions, and `bun run dev` for all apps at once.

## Decisions

| Run | Question | Chosen | Alternatives | Basis |
| --- | --- | --- | --- | --- |
| 1 | What does Bun replace? | Everything: package manager, backend runtime, test runner | Package manager only (recommended); package manager and runtime | User, 2026-12-22 |
| 1 | How do the parts follow each other? | Three runs, the later two without a new approval. **Withdrawn on 2026-12-23:** they are written down here for later | An approval for each run; one large run | User |
| 1 | Are the pnpm lockfile and workspace file deleted? | Yes, after the conversion | Keep both | User, 2026-12-22 |
| 1 | What does the API image install? | `--omit=peer`, with `@opentelemetry/api` as a direct dependency | A plain production install: about twice the size, with test tools | User, 2026-12-22 |
| 1 | From where does `eval:check` resolve a relative path? | From the repository root | Keep `INIT_CWD`, which Bun never sets | User, with the plan |
| 1 | Are old specs and ADRs rewritten? | No; ADR-100 says how to read them | Rewrite about 15 historical files | User, with the plan |
| 2 | Which image ends the API build? | `oven/bun:1.5.0-alpine`, user `bun` | The Debian slim image; the Node.js image with Bun copied in | User, 2026-12-23 |
| 2 | How does one Compose file start old and new images? | It calls `node`, which the Bun image links to Bun | A shell line that picks a runtime | User, 2026-12-23 |
| 2 | What about `$` in `.env`? | Write `\$` | A preload that reads `.env` as Node.js does | User, 2026-12-23 |
| 2 | Where do the integration tests run? | On Bun, with Vitest and `--pool=threads` | On Node.js, with only the spawned processes on Bun | User, 2026-12-23 |
| 3 | How far does the move go? | All suites | Unit suites only; API unit tests on Bun with Vitest; keep Vitest | User, 2026-12-23 |
| 3 | Where do the types of `'vitest'` come from? | `bun-types` | The `vitest` package, kept for its types | User, 2026-12-23 |
| 3 | Are the Vitest config files deleted? | Yes | Keep them, unused | User, 2026-12-23 |

## Out of scope

- Upgrading dependencies.
- Pushing or deploying.
