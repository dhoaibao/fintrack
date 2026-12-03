<!-- b-init-managed:start -->
# Agent Instructions

## Repository Purpose

FinTrack is a web app for Vietnamese users to track spending and plan their personal finances. It is multi-user and self-hosted on a VPS with Docker. The repository is a pnpm + Turborepo monorepo: the web app, the API with its worker, browser tests, shared packages, and docs. Phases 1 and 2 are implemented. The features of phase 3 (the budget, recurring transactions, goals, debts, notifications, the full overview, and the automation rules) are built, and the phase waits for the acceptance that only the user's own period close can give. A [UI redesign](docs/specs/ui-redesign.md) has rebuilt every screen with one set of tokens and components, in a Light or a Dark theme that each device chooses; the screens that have no backend are [still to come](docs/specs/ui-redesign-remaining-runs.md).

## Project Operating Guide

### Read before working

- [`docs/DESIGN.md`](docs/DESIGN.md): UI standard: rules for every screen, tokens, the F01–F07 component patterns, and the S01–S09 screens. Token values are in `packages/ui/src/theme.css`.
- [`docs/specs/architecture.md`](docs/specs/architecture.md): target architecture, modules, data, and roadmap.
- [`docs/specs/ui-redesign.md`](docs/specs/ui-redesign.md): the approved redesign, its parts in order, and the rules for each.
- [`docs/specs/ui-redesign-backend.md`](docs/specs/ui-redesign-backend.md): the approved spec of the parts of the redesign that need a backend; its runs are in the [program record](docs/specs/ui-redesign-backend-runs.md).
- [`docs/specs/phase-3-financial-planning.md`](docs/specs/phase-3-financial-planning.md): scope, slices, and acceptance criteria of the current phase. Phase 2 is in [`docs/specs/phase-2-ai-quick-add.md`](docs/specs/phase-2-ai-quick-add.md) and is implemented.
- [`docs/decisions/`](docs/decisions/README.md): [ADR-001](docs/decisions/ADR-001-tech-stack.md) (stack), [ADR-002](docs/decisions/ADR-002-money-and-tenancy.md) (money and workspaces), [ADR-003](docs/decisions/ADR-003-ai-providers.md) (AI providers), [ADR-004](docs/decisions/ADR-004-design-source-of-truth.md) (design source of truth), [ADR-005](docs/decisions/ADR-005-quick-input-and-split-rules.md) (quick input, money wire format, split expenses), [ADR-006](docs/decisions/ADR-006-design-system-foundation.md) (design system foundation), [ADR-007](docs/decisions/ADR-007-overlay-components.md) (overlay components), [ADR-008](docs/decisions/ADR-008-api-error-contract.md) (API error format), [ADR-009](docs/decisions/ADR-009-transactional-email-brevo.md) (transactional email), [ADR-010](docs/decisions/ADR-010-transaction-title.md) (transaction title), [ADR-011](docs/decisions/ADR-011-e2e-email-capture.md) (browser e2e email capture), [ADR-012](docs/decisions/ADR-012-workspace-routing.md) (workspace routing), [ADR-013](docs/decisions/ADR-013-workspace-isolation-rls.md) (workspace isolation, RLS deferred), [ADR-014](docs/decisions/ADR-014-production-deployment.md) (production deployment), [ADR-015](docs/decisions/ADR-015-feature-first-delivery-order.md) (features first, deployment last), [ADR-016](docs/decisions/ADR-016-ai-master-key-and-internal-providers.md) (AI master key, internal providers), [ADR-017](docs/decisions/ADR-017-quick-add-screen-deviations.md) (quick-add screen before AI, canvas deviations), [ADR-018](docs/decisions/ADR-018-command-palette.md) (command palette, canvas deviations), [ADR-019](docs/decisions/ADR-019-ai-provider-calls.md) (calls to AI providers, connection test), [ADR-020](docs/decisions/ADR-020-ai-providers-screen.md) (provider settings screen, canvas deviations), [ADR-021](docs/decisions/ADR-021-ai-parse-chain.md) (parsing with AI providers: the chain, the record, what the screens say), [ADR-022](docs/decisions/ADR-022-e2e-beside-dev.md) (browser e2e beside `pnpm dev`), [ADR-023](docs/decisions/ADR-023-quick-add-ai-states.md) (AI states of quick add, one parse at a time), [ADR-024](docs/decisions/ADR-024-ai-monthly-figures.md) (monthly figures on the provider screen), [ADR-025](docs/decisions/ADR-025-evaluation-labels.md) (the label file of the AI evaluation and its checker), [ADR-026](docs/decisions/ADR-026-provider-empty-wallet.md) (a wallet that the provider leaves empty), [ADR-027](docs/decisions/ADR-027-toast-placement-and-key-hints.md) (toasts over a dialog, shortcut names by device), [ADR-028](docs/decisions/ADR-028-split-only-piece.md) (a part of quick input that only says how to split), [ADR-029](docs/decisions/ADR-029-split-people-piece.md) (a split part that names people), [ADR-030](docs/decisions/ADR-030-no-ai-evaluation.md) (no evaluation of AI quick add), [ADR-031](docs/decisions/ADR-031-pending-items.md) (pending quick-add items), [ADR-032](docs/decisions/ADR-032-budget-slice-1.md) (budget slice 1), [ADR-033](docs/decisions/ADR-033-recurring-and-period-job.md) (recurring transactions, period close job), [ADR-034](docs/decisions/ADR-034-recurring-rules-backend.md) (recurring rules in the backend), [ADR-035](docs/decisions/ADR-035-recurring-rules-screen.md) (the screen that manages recurring rules), [ADR-036](docs/decisions/ADR-036-goals-and-funds.md) (goals and funds), [ADR-037](docs/decisions/ADR-037-debts.md) (debts), [ADR-038](docs/decisions/ADR-038-notifications.md) (notifications), [ADR-039](docs/decisions/ADR-039-overview.md) (the full overview), [ADR-040](docs/decisions/ADR-040-budget-automation-rules.md) (the automation rules of the budget), [ADR-041](docs/decisions/ADR-041-repository-only-sources.md) (the repository is the only source of design and decisions), [ADR-042](docs/decisions/ADR-042-design-md-source.md) (DESIGN.md is the design standard, canvas files removed), [ADR-043](docs/decisions/ADR-043-ui-redesign-foundations.md) (redesign foundations: tokens, Dark theme, font, icon), [ADR-044](docs/decisions/ADR-044-redesign-shared-components.md) (redesign shared components: floating layers, redesign scope), [ADR-045](docs/decisions/ADR-045-redesign-pickers.md) (redesign pickers and filter, dates in the product's own code, three runs of part 2), [ADR-046](docs/decisions/ADR-046-redesign-remaining-components.md) (redesign of the remaining shared components), [ADR-047](docs/decisions/ADR-047-redesign-app-shell.md) (redesign of the app shell), [ADR-048](docs/decisions/ADR-048-redesign-overview.md) (redesign of the overview), [ADR-049](docs/decisions/ADR-049-redesign-transactions.md) (redesign of the transactions), [ADR-050](docs/decisions/ADR-050-redesign-recurring.md) (redesign of the recurring rules), [ADR-051](docs/decisions/ADR-051-redesign-budget.md) (redesign of the budget), [ADR-052](docs/decisions/ADR-052-redesign-goals.md) (redesign of the goals), [ADR-053](docs/decisions/ADR-053-redesign-debts.md) (redesign of the debts), [ADR-054](docs/decisions/ADR-054-redesign-ai.md) (redesign of AI quick add and the providers), [ADR-055](docs/decisions/ADR-055-redesign-notifications.md) (redesign of the notifications), [ADR-056](docs/decisions/ADR-056-redesign-auth.md) (redesign of sign-in, sign-up, and verification), [ADR-057](docs/decisions/ADR-057-one-look.md) (one look and one set of tokens), [ADR-058](docs/decisions/ADR-058-redesign-followups.md) (the issues that the redesign runs deferred), [ADR-059](docs/decisions/ADR-059-redesign-theme-choice.md) (the theme choice, the script before the first paint), [ADR-060](docs/decisions/ADR-060-deploy-with-ghcr.md) (deployment by the GHCR guide, without row-level security or backup), [ADR-061](docs/decisions/ADR-061-redesign-vertical-slices.md) (the backend parts of the redesign as vertical slices), [ADR-062](docs/decisions/ADR-062-redesign-tx-menu-categories.md) (the transaction menu, custom categories), [ADR-063](docs/decisions/ADR-063-redesign-password-reset.md) (password reset, the email lock), [ADR-064](docs/decisions/ADR-064-rule-from-transaction-starts-tomorrow.md) (a rule made from a transaction starts tomorrow), [ADR-065](docs/decisions/ADR-065-redesign-wallets.md) (wallets of one's own, their order, the default wallet).

### Architecture and change map

Code lives in `apps/web`, `apps/api` (HTTP entry `src/main.ts`, worker entry `src/worker.ts`), `apps/e2e` (Playwright browser tests), `apps/eval` (offline tools of the AI evaluation, unused since ADR-030: `pnpm eval:check`, [runbook](docs/runbooks/check-evaluation-labels.md)), `packages/{shared,ui,config}`, and `infra/`. `packages/config` holds the shared TypeScript and ESLint settings, and dependency versions shared between packages are in the catalog in `pnpm-workspace.yaml`. Place new code according to the [repository layout and module table](docs/specs/architecture.md#repository-layout). Modules call each other only through exported services and never access another module's tables.

Before wiring Better Auth into the API, read [Better Auth with NestJS](docs/references/better-auth-nestjs.md#implications-for-this-repo): it records a reproduced authorization bypass and the rule that avoids it.

### Sources of truth

- The `Status` line in each file under `docs/specs/` states whether that spec is `draft`, `approved`, or `implemented`.
- The design and the decisions in this repository are their only source; there is no online original ([ADR-041](docs/decisions/ADR-041-repository-only-sources.md)).
- For UI, `packages/ui/src/theme.css` holds the token values and [`docs/DESIGN.md`](docs/DESIGN.md) everything else ([ADR-042](docs/decisions/ADR-042-design-md-source.md)). See [the source-of-truth rules](docs/DESIGN.md#source-of-truth) before changing either.

### Documentation

See [`docs/README.md`](docs/README.md) before creating or updating project docs.

## Verification

Run from the repository root after `pnpm install --frozen-lockfile`:

- `pnpm format:check`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test` (Vitest; needs no database or Docker)
- `pnpm build`
- `docker compose -f infra/docker-compose.dev.yml up -d --wait && DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:integration` for the worker, the migrations, the table constraints, and the workspace context
- `docker compose -f infra/docker-compose.dev.yml up -d --wait && DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:e2e` for the browser flow from sign-up to undo; it needs Google Chrome; it uses ports 3100 and 5273, so `pnpm dev` can stay up ([ADR-022](docs/decisions/ADR-022-e2e-beside-dev.md))
- `bash infra/smoke-test.sh` for the production images and `infra/docker-compose.yml`; it needs Docker and port 18080, and removes the containers and the volume it creates

To run the app, follow [`docs/runbooks/run-local-dev.md`](docs/runbooks/run-local-dev.md). To deploy, follow [`docs/runbooks/deploy-production.md`](docs/runbooks/deploy-production.md). The only workflow, `.github/workflows/docker-publish.yml`, publishes the images of a push to `main`, deploys them only while the repository variable `DEPLOY_ENABLED` is `true`, and runs none of these checks.
<!-- b-init-managed:end -->

## Project Rules

These rules are mandatory.

- ALWAYS ask before deleting files or directories, pushing, or doing anything that touches the remote (`origin`).
- Money is `bigint` VND and always positive; the direction lives in `kind`. Never use floating-point numbers for money.
- Every business-data query must be scoped by `workspace_id`. The only exceptions are the background jobs' queries that find due work, one for each module that has any, which select workspace ids only ([ADR-034](docs/decisions/ADR-034-recurring-rules-backend.md#finding-due-work)).
- AI API keys are used only in the backend and are encrypted at rest; only the last 4 characters are ever returned.
- The UI is in Vietnamese, with no emoji. Take colors from the tokens in `packages/ui/src/theme.css`; take typography and corner radii from those tokens, or from the lists in `docs/DESIGN.md` where it goes outside the token scale. Never invent values.
- When deviating from a spec or ADR, record a new ADR in `docs/decisions/` and tell the user.
- Do not work outside the scope of an `approved` spec; ask when unclear.
