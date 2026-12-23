# ADR-100: Bun is the package manager

- Status: Accepted
- Date: 2026-12-22
- Supersedes: [ADR-001](ADR-001-tech-stack.md) (pnpm in its monorepo line only; Turborepo, the workspaces, and the rest of ADR-001 stand)

## Context

On 2026-12-22 the user asked to move the project from pnpm to Bun 1.5.0: first the package manager, then the runtime of the backend, then the test runner. The [program record](../specs/bun-migration.md) holds the three runs; the last two are for later. This ADR covers the first.

## Decision

- **Bun 1.5.0** installs the dependencies, links the workspaces, and runs the scripts. `packageManager` in `package.json` and the Dockerfiles name the version. Turborepo still orders the tasks.
- **Node.js 24 still runs everything else:** the API, the worker, the migrator, Vite, Vitest, and Playwright. No script uses `bun --bun`. Since [ADR-101](ADR-101-bun-runtime.md), Bun runs the backend.
- **One lockfile, `bun.lock`,** converted from `pnpm-lock.yaml`. Every package kept its version and its integrity hash.
- **Where the pnpm settings went:**

  | In `pnpm-workspace.yaml` | Now |
  | --- | --- |
  | `packages`, `catalog` | `workspaces` in `package.json` |
  | `allowBuilds` | `trustedDependencies` in `package.json`: only `@swc/core` and `esbuild` may run install scripts |
  | `minimumReleaseAge: 1440` (minutes), strict | `minimumReleaseAge = 86400` (seconds) in `bunfig.toml`. A younger release fails the install; one that is already in `bun.lock` is not checked again |

- **The isolated linker,** set in `bunfig.toml`, so that a package still cannot import what it does not declare.
- **TypeScript stays on 6** in the catalog: the Better Auth wrapper rejects 7. JSON has no place for that comment, so it is here. Since [ADR-103](ADR-103-bun-lint-format-check.md), `typecheck` runs `bun check`, which reports as TypeScript 7.1 does.
- **The API image** installs with `--production --omit=peer`. Without `--omit=peer`, optional peers bring in Vite, Vitest, jsdom, and drizzle-kit, and `node_modules` doubles from about 100 MB. pg-boss imports `@opentelemetry/api`, which it declares only as a peer, so that package is now a direct dependency of `apps/api`, at the version that was already installed.

## Consequences

- Scripts are called with `bun run <name>`. `bun test` and `bun build` are Bun's own test runner and bundler, not the scripts of this repository.
- A package that the API needs at run time and that is only a peer of another one has to be added to `apps/api` by hand. The smoke test fails when a service does not start without it.
- The API image holds two copies of the same `drizzle-orm` version, because without the peers the API and the Better Auth adapter resolve it apart; the development install holds one. This works, and only the smoke test runs that layout.
- Nothing stops a developer from using another Bun version than the one in `packageManager`.
- Bun does not say where a root script was called, so `bun run eval:check` resolves a relative path from the repository root.
- Implemented specs and older ADRs keep their pnpm commands, as the record of what was run. Read `pnpm <script>` as `bun run <script>`, `pnpm --filter <package> <script>` as `bun run --filter <package> <script>`, and `pnpm install` as `bun install`. A script that asks questions, such as `db:generate` of `apps/api`, needs `bun run --cwd <folder> <script>` instead: `--filter` gives it no terminal.
