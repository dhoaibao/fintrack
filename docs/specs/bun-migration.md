# Migration from pnpm to Bun

- Status: draft
- Date: 2026-12-22, last changed 2026-12-23

The first two of three runs are done in the repository. The third is written down here to be done later: **it is not approved, and it needs its own plan, with acceptance criteria that the user approves, before any code changes.**

## Goal

Bun 1.5.0 replaces pnpm, then Node.js as the runtime of the backend, then Vitest.

## Runs

| Run | Goal | State |
| --- | --- | --- |
| 1. `bun-package-manager` | Bun is the package manager, the workspace tool, and the script runner. Node.js 24, Vitest, and Turborepo stay. | Done: [ADR-100](../decisions/ADR-100-bun-package-manager.md) |
| 2. `bun-runtime` | The API, the worker, and the migrator run on Bun in development and in production. | Done, not yet deployed: [ADR-101](../decisions/ADR-101-bun-runtime.md) |
| 3. `bun-test` | The Vitest suites move to `bun test`. | To do |

Run 2 comes before run 3, so that the tests move last, onto the runtime that production uses. Neither needs the other.

## Run 2: the backend on Bun

Done on 2026-12-23; [ADR-101](../decisions/ADR-101-bun-runtime.md) records the runtime, the rollback, and what differs from Node.js. **After the first deploy, the user checks** that an existing account can sign in, that one real email arrives, and that the connection test of a saved AI provider passes.

**What the trials showed** (Bun 1.5.0, before the change)

- Bun expands `$` in a `.env` value, also inside single quotes. Whether it loads `.env` by itself was not tried; the scripts name the file.
- The API's tests, the guard on provider addresses, sessions, password hashes, stored provider keys, shutdown, and locale output behaved as on Node.js.
- `bun --watch` restarts after `tsc --watch`, without running the shutdown hooks.
- Idle memory was about 80 MiB for the API and 60 MiB for the worker, against about 220 and 235 MiB on Node.js.

## Run 3: the tests on `bun test`

**What there is** (2026-12-23)

| Package | Tests | What makes the move harder |
| --- | --- | --- |
| `apps/web` | 1302 | jsdom, 57 `vi.mock`, 21 `vi.useFakeTimers`, about 150 `vi.stubGlobal` or `vi.stubEnv`, 17 `vi.hoisted` or `vi.importActual` |
| `packages/shared` | 823 | Nothing found |
| `packages/ui` | 769 | jsdom, and `css: true`, because the token scan reads CSS sources; 23 `vi.stubGlobal`, and one each of `vi.mock`, `vi.useFakeTimers`, and `vi.hoisted` |
| `apps/api` | 628 | SWC emits the decorator metadata that NestJS needs; the config sets the environment variables; 15 `vi.stubEnv`, 2 `vi.stubGlobal` |
| `apps/api`, integration | 466 | `globalSetup` with `inject`, one worker (`fileParallelism: false`) |
| `apps/eval` | 111 | Runs `check.ts` with the runtime of the test itself |
| `apps/admin` | 66 | jsdom, 7 `vi.mock`, 3 `vi.hoisted`, 2 `vi.stubGlobal` |

The browser tests stay on Playwright.

**Find out first**

1. Which of these have a counterpart in `bun test`: hoisted module mocks that do not leak into other files, fake timers with a set date, `stubGlobal` and `stubEnv`, a global setup that passes values to the tests, and decorator metadata?
2. Does jsdom 31 work on Bun with Testing Library?
3. Is it worth it? If the slowest suite, `apps/web` (85 s alone), does not get faster, keeping Vitest is a fair answer.

**Suggested order:** `packages/shared` and `apps/eval` first, as a trial; then `apps/api`; then the three packages with jsdom. Stop after the trial if it does not pay off.

**Accept it when** every package reports at least the number of tests above, and none is skipped or weakened to pass.

**Risk:** no change to production, but a large change to the tests that protect it.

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

## Out of scope

- Upgrading dependencies.
- Pushing or deploying.
