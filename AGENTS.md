<!-- b-init-managed:start -->
# Agent Instructions

## Repository Purpose

FinTrack is a web app for Vietnamese users to track spending and plan their personal finances. Its UI is in Vietnamese by default, with English as a second language ([ADR-090](docs/decisions/ADR-090-multi-language.md)). It is multi-user and self-hosted on a VPS with Docker. The repository is a Bun + Turborepo monorepo: the web app, the admin app, the API with its worker, browser tests, shared packages, and docs.

## Project Operating Guide

### Read before working

- [`docs/DESIGN.md`](docs/DESIGN.md): UI standard: rules for every screen, tokens, the F01–F07 component patterns, and the S01–S11 screens. Token values are in `packages/ui/src/theme.css`.
- [`docs/specs/architecture.md`](docs/specs/architecture.md): target architecture, modules, data, and roadmap.
- [`docs/specs/phase-3-financial-planning.md`](docs/specs/phase-3-financial-planning.md): scope, slices, and acceptance criteria of the current phase. Its features are built and wait for the user's own acceptance; [ADR-105](docs/decisions/ADR-105-budget-calendar-month.md) replaces its budget periods with calendar months.
- [`docs/specs/`](docs/specs/): one spec per feature or program. Find the spec for the area you change and read its `Status` line; most are `implemented` and record the accepted behavior.
- [`docs/decisions/`](docs/decisions/): the ADRs; the filename names each decision. Search them for the area you change, because many record deviations from a spec. The ones that constrain most changes are [ADR-001](docs/decisions/ADR-001-tech-stack.md) (stack), [ADR-002](docs/decisions/ADR-002-money-and-tenancy.md) (money and workspaces), [ADR-005](docs/decisions/ADR-005-quick-input-and-split-rules.md) (money wire format), [ADR-008](docs/decisions/ADR-008-api-error-contract.md) (API error format), [ADR-012](docs/decisions/ADR-012-workspace-routing.md) (workspace routing), and [ADR-013](docs/decisions/ADR-013-workspace-isolation-rls.md) (workspace isolation, RLS deferred).

### Architecture and change map

Code lives in `apps/web`, `apps/admin` (the admin app of its own, S11), `apps/api` (HTTP entry `src/main.ts`, worker entry `src/worker.ts`), `apps/e2e` (Playwright browser tests), `apps/eval` (offline tools of the AI evaluation, unused since ADR-030: `bun run eval:check`, [runbook](docs/runbooks/check-evaluation-labels.md)), `packages/{shared,ui,config}`, and `infra/`. `packages/config` holds the shared TypeScript settings, `bunfig.toml` the lint and format settings, and dependency versions shared between packages are in the catalog in the root `package.json`. Place new code according to the [repository layout and module table](docs/specs/architecture.md#repository-layout). Modules call each other only through exported services and never access another module's tables.

Before wiring Better Auth into the API, read [Better Auth with NestJS](docs/references/better-auth-nestjs.md#implications-for-this-repo): it records a reproduced authorization bypass and the rule that avoids it.

### Sources of truth

- The `Status` line in each file under `docs/specs/` states whether that spec is `draft`, `approved`, or `implemented`.
- The design and the decisions in this repository are their only source; there is no online original ([ADR-041](docs/decisions/ADR-041-repository-only-sources.md)).
- For UI, `packages/ui/src/theme.css` holds the token values and [`docs/DESIGN.md`](docs/DESIGN.md) everything else ([ADR-042](docs/decisions/ADR-042-design-md-source.md)). See [the source-of-truth rules](docs/DESIGN.md#source-of-truth) before changing either.

### Generated files and companion changes

- After changing an `apps/api/src/<module>/<module>.schema.ts`, generate a migration as in [Change the database schema](docs/runbooks/run-local-dev.md#change-the-database-schema). Do not edit the files in `apps/api/drizzle/` by hand.
- Email copies the Light token values it uses into `apps/api/src/notification/email-theme.ts`; change it with `theme.css` ([ADR-070](docs/decisions/ADR-070-email-templates.md)). Its test fails when they differ.
- The app icon sources are in `apps/web/icons`. After changing one, run `bun run --filter @fintrack/e2e icons` (needs Google Chrome) to render the exports into `apps/web/public`.

### Documentation

See [`docs/README.md`](docs/README.md) before creating or updating project docs.

## Verification

Run from the repository root after `bun install --frozen-lockfile`. Bun is the package manager, the script runner ([ADR-100](docs/decisions/ADR-100-bun-package-manager.md)), the runtime of the API, the worker, and the migrator ([ADR-101](docs/decisions/ADR-101-bun-runtime.md)), the test runner ([ADR-102](docs/decisions/ADR-102-bun-test.md)), and the type checker, linter, and formatter ([ADR-103](docs/decisions/ADR-103-bun-lint-format-check.md)); Node.js runs Vite and Playwright. Never leave out `run`: `bun test` and `bun build` are other commands.

- `bun run format:check`
- `bun run lint`
- `bun run typecheck`
- `bun run test` (`bun test`; needs no database or Docker)
- `bun run build`
- `docker compose -f infra/docker-compose.dev.yml up -d --wait && DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:integration` for the worker, the migrations, the table constraints, and the workspace context
- `docker compose -f infra/docker-compose.dev.yml up -d --wait && DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:e2e` for the browser flow from sign-up to undo; it needs Google Chrome; it uses ports 3100, 5273, and 5274, so `bun run dev` can stay up ([ADR-022](docs/decisions/ADR-022-e2e-beside-dev.md))
- `bash infra/smoke-test.sh` for the production images and `infra/docker-compose.yml`; it needs Docker and ports 18080 and 18081, and removes the containers and the volume it creates

To run the app, follow [`docs/runbooks/run-local-dev.md`](docs/runbooks/run-local-dev.md). To deploy, follow [`docs/runbooks/deploy-production.md`](docs/runbooks/deploy-production.md). The only workflow, `.github/workflows/docker-publish.yml`, publishes the images of a push to `main`, deploys them only while the repository variable `DEPLOY_ENABLED` is `true`, and runs none of these checks.
<!-- b-init-managed:end -->

## Project Rules

These rules are mandatory.

- ALWAYS ask before deleting files or directories, pushing, or doing anything that touches the remote (`origin`).
- Money is `bigint` VND and always positive; the direction lives in `kind`. Never use floating-point numbers for money.
- Every business-data query must be scoped by `workspace_id`. The only exceptions are the background jobs' queries that find due work, one for each module that has any, which select workspace ids only ([ADR-034](docs/decisions/ADR-034-recurring-rules-backend.md#finding-due-work)), and the admin routes' count of each user's memberships, which names no workspace and reads no business table ([ADR-089](docs/decisions/ADR-089-admin-access.md#queries-across-workspaces)).
- AI API keys are used only in the backend and are encrypted at rest; only the last 4 characters are ever returned.
- The UI is in Vietnamese by default, with English from the typed dictionaries ([ADR-090](docs/decisions/ADR-090-multi-language.md)); a change to a screen's text changes both. No emoji. Take colors from the tokens in `packages/ui/src/theme.css`; take typography and corner radii from those tokens, or from the lists in `docs/DESIGN.md` where it goes outside the token scale. Never invent values.
- When deviating from a spec or ADR, record a new ADR in `docs/decisions/` and tell the user.
- Do not work outside the scope of an `approved` spec; ask when unclear.
