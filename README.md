# FinTrack

FinTrack is a web app for Vietnamese users to track spending and plan their personal finances. It is multi-user and self-hosted on a VPS with Docker. The interface is in Vietnamese, and all money is in whole đồng (VND).

## Features

- **Accounts:** sign-up with email verification, sign-in, and password reset.
- **Wallets:** cash, bank, e-wallet, savings, and credit wallets; ordering, a default wallet, archive and restore, and balance adjustments.
- **Transactions:** income, expenses, transfers between wallets, split expenses, custom categories, and recurring rules.
- **Quick add:** type a sentence such as `cf 35k, grab 52k momo, lẩu 420k chia 4` (coffee 35k, a 52k ride paid with MoMo, a 420k hotpot split four ways). The user's own AI providers (OpenAI-compatible, Anthropic, or Gemini) read it, so quick add needs at least one.
- **Budget:** 6 jars, 50/30/20, envelopes, or zero-based, for each calendar month, split from the income that was recorded, with the spending pace.
- **Goals:** an emergency fund and savings goals, with automatic contributions.
- **Debts:** credit cards, installments, and personal debts, with Avalanche and Snowball repayment orders.
- **Overview and notifications:** cash flow and spending against last month; budget and debt alerts in the app and by email.
- **Themes:** Light or Dark, chosen on each device.

## Status

| Work                                                                    | State                                                                                                                                                                         |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Phase 1: foundation and bookkeeping](docs/specs/phase-1-foundation.md) | Implemented                                                                                                                                                                   |
| [Phase 2: AI quick add](docs/specs/phase-2-ai-quick-add.md)             | Implemented                                                                                                                                                                   |
| [Phase 3: financial planning](docs/specs/phase-3-financial-planning.md) | Features built; waits for the user's acceptance after trying the new budget                                                                                                   |
| [UI redesign](docs/specs/ui-redesign.md)                                | Existing screens rebuilt; creating and switching workspaces and the getting-started card are [still to come](docs/specs/ui-redesign-backend-runs.md#where-the-program-stands) |
| [Phase 4: open to other users](docs/specs/phase-4-public-launch.md)     | Draft; includes statement import, PWA, and account and data features                                                                                                          |

## Tech stack

- **Web:** React 19, Vite, TanStack Router and Query, Tailwind CSS, Radix UI, Lucide.
- **API and worker:** NestJS 12, Better Auth, Zod, pg-boss.
- **Data:** PostgreSQL 18 with Drizzle ORM.
- **Tooling:** TypeScript, Bun workspaces, Turborepo, `bun test`, `bun check`, `bun lint`, `bun fmt`, Playwright.
- **Email and deployment:** Brevo, Docker Compose, nginx, GitHub Actions, and GHCR.

The reasons are in [ADR-001](docs/decisions/ADR-001-tech-stack.md).

## Repository layout

| Path              | Contents                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| `apps/web`        | React single-page app                                                                            |
| `apps/admin`      | Admin app for user accounts, served on a host name of its own                                    |
| `apps/api`        | HTTP API (`src/main.ts`) and background worker (`src/worker.ts`)                                 |
| `apps/e2e`        | Playwright browser tests                                                                         |
| `apps/eval`       | Offline tools of the AI evaluation, [no longer used](docs/decisions/ADR-030-no-ai-evaluation.md) |
| `packages/shared` | Schemas, types, money and date functions, quick-input parser                                     |
| `packages/ui`     | UI components and design tokens                                                                  |
| `packages/config` | Shared TypeScript settings                                                                       |
| `infra`           | Docker Compose files, nginx configuration, smoke test                                            |
| `docs`            | Specs, decisions, runbooks, design standard                                                      |

## Getting started

You need Node.js 24.15 or later, Bun 1.5.0, and Docker with Compose. Ports 3000, 5173, 5174, and 5433 must be free.

1. Install the dependencies:

   ```sh
   bun install --frozen-lockfile
   ```

2. Start PostgreSQL:

   ```sh
   docker compose -f infra/docker-compose.dev.yml up -d --wait
   ```

3. Create `.env`, then set `BETTER_AUTH_SECRET`, `BREVO_API_KEY`, and `EMAIL_FROM`. Email verification needs a real Brevo key and a verified sender:

   ```sh
   cp -n .env.example .env
   ```

4. Create the tables:

   ```sh
   bun run db:migrate
   ```

5. Start the web app, the API, the worker, and the admin app:

   ```sh
   bun run dev
   ```

6. Open `http://localhost:5173`.

The [local development runbook](docs/runbooks/run-local-dev.md) covers the optional AI settings, schema changes, the component gallery, and troubleshooting.

## Checks

Keep the `run`: `bun test` and `bun build` are other commands of Bun.

| Command                    | What it checks                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `bun run format:check`     | Formatting                                                                                                                   |
| `bun run lint`             | Lint rules                                                                                                                   |
| `bun run typecheck`        | Types                                                                                                                        |
| `bun run test`             | Unit and component tests; no database or Docker needed                                                                       |
| `bun run build`            | Production build                                                                                                             |
| `bun run test:integration` | Worker, migrations, table constraints, and workspace context                                                                 |
| `bun run test:e2e`         | Browser flows; needs Google Chrome and free ports 3100, 5273, and 5274                                                       |
| `bash infra/smoke-test.sh` | Production images and Compose file; needs Docker and ports 18080 and 18081, and removes the containers and volume it creates |

The integration and browser tests need the development database and its URL:

```sh
docker compose -f infra/docker-compose.dev.yml up -d --wait
DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:integration
DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:e2e
```

## Deployment

A push to `main` publishes the API, web, and admin images to GHCR. The admin app runs only after the [operator steps](docs/runbooks/deploy-production.md#enable-the-admin-app). They are deployed only while the repository variable `DEPLOY_ENABLED` is `true`. The workflow runs none of the checks above, and the production setup has no database backup. Follow the [production deployment runbook](docs/runbooks/deploy-production.md).

## Documentation

- [Documentation index](docs/README.md)
- [Architecture](docs/specs/architecture.md)
- [Design standard](docs/DESIGN.md)
- [Architecture decisions](docs/decisions/README.md)
- [Instructions for coding agents](AGENTS.md)
