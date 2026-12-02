# Phase 1: Foundation and bookkeeping

Status: implemented

## Goal

Bao can use FinTrack daily on a local machine to record transactions: sign up, get a default wallet and categories, add, edit, and delete transactions with undo, and view a reduced overview. This phase also sets up the monorepo skeleton, design system, and test pipeline that later phases build on.

References:

- Design: [docs/DESIGN.md](../DESIGN.md), codes F01–F07, S01, S03, S08. The artboards named below were removed ([ADR-042](../decisions/ADR-042-design-md-source.md)).
- Architecture: [architecture.md](architecture.md).
- Decisions: [ADR-001](../decisions/ADR-001-tech-stack.md), [ADR-002](../decisions/ADR-002-money-and-tenancy.md).

## Requirements

### 1. Monorepo and dev environment

- pnpm workspaces + Turborepo.
  - Apps and packages: `apps/web`, `apps/api`, `packages/shared`, `packages/ui`, `packages/config`.
  - Commands: lint, format, typecheck, test, build.
- `infra/docker-compose.dev.yml` includes PostgreSQL ([ADR-009](../decisions/ADR-009-transactional-email-brevo.md)); provide `.env.example`.
- Runbook `docs/runbooks/run-local-dev.md`, with a Verify step.
- Check the latest version of each library when installing it. If Tailwind is not v4, convert `theme.css` to the matching syntax and record an ADR.

### 2. Design system (`packages/config`, `packages/ui`)

- Bring in `packages/ui/src/theme.css`; colors come from its tokens, and font sizes and radii come from the tokens or from [docs/DESIGN.md](../DESIGN.md) ([ADR-042](../decisions/ADR-042-design-md-source.md)).
- Base components: Button, Input, MoneyInput, Card, Chip, Tabs, Toast (with "Hoàn tác", undo), Dialog, Sheet, EmptyState, Skeleton, AmountText (₫ in a separate span at 60%).
- Compare against canvas artboards F01, F02, F05, F07.

### 3. Backend (`apps/api`)

- **Modules:** `auth`, `workspace`, `wallet`, `category`, `transaction`.
- **Auth:** Better Auth with email + password, with email verification through Brevo ([ADR-009](../decisions/ADR-009-transactional-email-brevo.md)); sign-up automatically creates a personal workspace, 1 "Tiền mặt" (cash) wallet, and a default set of Vietnamese categories.
- **Transactions:**
  - Add, edit, soft delete, undo.
  - Wallet transfer (`to_wallet_id`).
  - Split expense (`transaction_splits`).
  - Filter by kind, wallet, category, and date range; group by day with totals.
- **Wallet balance:** computed from transactions.
- **General:** health check at `/api/health`; errors are returned in one consistent format with an error code.
- Empty NestJS worker, connected to pg-boss, with no jobs yet.

### 4. Shared (`packages/shared`)

- `parseVnMoney(text)` reads: 35k, 2tr5, 1,2tr, 3 củ, 1 lít/xị (= 100k), 150.000, 1.250.000, 1tr250; returns `null` when it cannot read the input.
- `formatVnd(amount)` returns a string with a dot as the thousands separator and a true minus sign "−".
- `splitQuickInput(text)` splits the input on commas and newlines.
- Zod schemas for wallet, category, and transaction, shared by web and api.

### 5. Frontend (`apps/web`)

- **App shell:**
  - Desktop: top tab bar.
  - Mobile: floating pill bottom bar and an Add button (per F07, S01).
- **Screens:**
  - Sign-up, sign-in, email verification.
  - S08 mobile 01: state with no transactions yet.
  - S03: list grouped by day, filter chips, detail, add, edit, delete with an 8-second "Hoàn tác" (undo) toast; desktop has a table and a detail panel.
  - Reduced S01: total assets, this month's income and expenses, today's transactions.

## Acceptance criteria

- **AC-1:** `pnpm install && pnpm dev` runs web + api with PostgreSQL and Brevo ([ADR-009](../decisions/ADR-009-transactional-email-brevo.md)), following the runbook.
- **AC-2:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` all pass.
- **AC-3:** `parseVnMoney` has unit tests for every format in section 4, including the cases that return `null`.
- **AC-4:** Playwright e2e test: sign up → verify email → add the transaction "−35.000 ₫ Cà phê" → delete → "Hoàn tác" (undo) → the transaction is still intact.
- **AC-5:** A test proves that workspace A cannot read or modify workspace B's transactions.
- **AC-6:** Money is stored as `bigint` and displayed according to the rules in DESIGN.md (separate ₫ span, "−" sign, tabular-nums).
- **AC-7:** The S03 and reduced S01 UI match the canvas artboards at both 1440px and 390px; touch targets on mobile are at least 44px.

## Out of scope

- AI quick add, budgets, goals, debts, recurring transactions.
- Statement import, Google sign-in, VPS deployment, PWA.
