# FinTrack target architecture

Status: approved

The reasons for each choice are in [ADR-001](../decisions/ADR-001-tech-stack.md), [ADR-002](../decisions/ADR-002-money-and-tenancy.md), [ADR-003](../decisions/ADR-003-ai-providers.md), [ADR-014](../decisions/ADR-014-production-deployment.md), and [ADR-015](../decisions/ADR-015-feature-first-delivery-order.md).

## Goal

A TypeScript monorepo with a React SPA frontend and a separate NestJS backend, running on PostgreSQL. Everything is packaged with Docker Compose on one VPS. Data is partitioned by workspace from the start.

## Requirements

### Deployment

```
Browser (React + PWA)
   │ HTTPS
   ▼
Cloudflare proxy (TLS)
   │ HTTPS
   ▼
host nginx (TLS; shared VPS, outside Compose)
   ▼
web · nginx (static web files, /api → api)        ── inside the VPS · Docker Compose ──
   ▼
api · NestJS (REST, quick-add parsing) ──► AI provider (user's key, outside the VPS)
   ▼
PostgreSQL (data + pg-boss queue) ◄── worker · NestJS (scheduled jobs, due reminders, email)
   ▼
backup (nightly pg_dump, encrypted) ──► S3 storage: R2 or B2 (outside the VPS)
```

The admin app has a path of its own, off until its Compose profile is switched on ([admin portal spec](admin-portal.md), [ADR-089](../decisions/ADR-089-admin-access.md), [ADR-104](../decisions/ADR-104-admin-through-host-nginx.md)): `admin.<DOMAIN>` → Cloudflare proxy → host nginx → an `admin` container on the loopback address, which serves the admin app and passes only email sign-in, sign-out, get-session, and `/api/admin/` to `api`. `web` answers 404 for `/api/admin/`.

### Repository layout

```
fintrack/
├─ apps/
│  ├─ web/          React + Vite, screens S01–S08
│  ├─ api/          NestJS: HTTP API + worker (same image, different start command)
│  ├─ admin/        React + Vite admin app, screen S11 (ADR-089)
│  ├─ e2e/          Playwright browser tests (bun run test:e2e) and their test-only API entry (ADR-011)
│  └─ eval/         offline tools of the AI evaluation: bun run eval:check (ADR-025; unused, ADR-030)
├─ packages/
│  ├─ shared/       Zod schemas, DTO types, money and date functions, "35k / 2tr5 / 3 củ" parser
│  ├─ ui/           shadcn components customized per docs/DESIGN.md, Tailwind entry CSS
│  └─ config/       shared tsconfig
├─ infra/           docker-compose.yml, nginx configs, backup scripts
└─ docs/
```

The browser tests start the API through their own entry, never through production code ([ADR-011](../decisions/ADR-011-e2e-email-capture.md)).

### NestJS modules (each has its own controller, service, and repository)

| Module | Responsibility | Screens |
| --- | --- | --- |
| `auth` | Sign-up, sign-in, sessions, email verification | S08 |
| `workspace` | Workspaces, members, currency, timezone | S07 |
| `wallet` | Wallets, bank accounts, credit cards, balances | S01, S03 |
| `transaction` | Transactions, wallet transfers, split expenses, recurring transactions, statement import | S03 |
| `category` | Categories, auto-categorization rules | S03, S04 |
| `budget` | 6 jars, 50/30/20, envelopes, zero-based; the income and the pace of a calendar month | S04 |
| `goal` | Goals, emergency fund, auto-contribution | S05 |
| `debt` | Debts, repayment schedules, Avalanche/Snowball simulation | S06 |
| `ai` | Provider profiles, fallback chain, parsing, learning from corrections | S02, S07 |
| `insight` | Suggestions, overview figures | S01 |
| `notification` | Due reminders, over-budget jar alerts, email | all |
| `admin` | User list and account actions for admins; no business data | S11 |
| `audit` | The record of admin actions | none |

Modules call each other only through exported services and never access another module's tables. Work that must happen after an event goes through an internal domain event. The alerts do not: the hourly planning run checks them ([ADR-038](../decisions/ADR-038-notifications.md)).

### Data

| Table | Main columns |
| --- | --- |
| `workspaces` | name, currency, timezone, month_start_day |
| `workspace_members` | workspace_id, user_id, role |
| `wallets` | type (cash, bank, ewallet, savings, credit), name, opening_balance, credit_limit, color, last4, include_in_net_worth, sort_order, archived_at |
| `categories` | parent_id, name, kind, icon, color_token, default_key |
| `transactions` | kind (expense, income, transfer, adjustment_in, adjustment_out), amount, wallet_id, to_wallet_id, category_id, occurred_at, title, note, source, ai_parse_id, recurring_rule_id, recurring_on (date), deleted_at |
| `transaction_splits` | transaction_id, total_amount, people_count, my_share |
| `recurring_rules` | workspace_id, kind, amount, wallet_id, category_id, title, note, rrule, starts_on, next_run_on (date), paused_at, pause_reason, deleted_at, created_by |
| `budget_plans` | method, revision; income, status, and the split and leftover columns are unused ([ADR-105](../decisions/ADR-105-budget-calendar-month.md)) |
| `budget_income_exclusions` | workspace_id, transaction_id: an income that the owner unticked |
| `budget_buckets` | plan_id, kind (jar, envelope, group), name, percent_bps, amount, parent_id |
| `bucket_categories` | bucket_id, category_id |
| `goals` | workspace_id, kind (emergency, sinking), name, icon, target, deadline (date), months, wallet_id, auto_amount, auto_day, auto_wallet_id, next_contribution_on (date), deleted_at, created_by |
| `goal_contributions` | workspace_id, goal_id, due_on (date), transaction_id |
| `debts` | workspace_id, kind (credit_card, installment, personal, pay_later [ADR-076](../decisions/ADR-076-debt-pay-later-kind.md)), name, icon, lender, principal, owed_base (signed), apr_bps, min_payment, statement_day (a card's, or a pay_later's bill day 14 or 24, [ADR-077](../decisions/ADR-077-debt-pay-later-purchase.md)), due_day, wallet_id (cards and pay_later), schedule_paid_base (set when a schedule is saved, [ADR-074](../decisions/ADR-074-debt-payment-schedule.md)), deleted_at, created_by |
| `debt_payments` | workspace_id, debt_id, transaction_id |
| `debt_schedule_entries` | workspace_id, debt_id, due_on (date), amount; unique per debt and date ([ADR-074](../decisions/ADR-074-debt-payment-schedule.md)) |
| `debt_settings` | workspace_id, strategy, extra_amount |
| `notifications` | workspace_id, user_id, type (jar_alert, debt_due), key (unique per user and type), payload, in_app, email_state, email_attempts, read_at |
| `notification_settings` | workspace_id, user_id, type, in_app, email |
| `ai_providers` | protocol, name, base_url, model, api_key_enc, key_last4, key_version, priority, temperature, timeout_ms, enabled |
| `ai_parses` | input_text, provider_id, latency_ms, status, result, corrections |
| `merchant_rules` | pattern, category_id, wallet_id, title, hit_count |
| `audit_logs` | actor_user_id (null for the command line), action, target_user_id, created_at; no foreign keys ([ADR-087](../decisions/ADR-087-disabled-users-and-audit.md)) |
| `users` | name, email, email_verified, image, role, banned, ban_reason, ban_expires ([ADR-089](../decisions/ADR-089-admin-access.md)) |
| `sessions` | user_id, token, expires_at, ip_address, user_agent, impersonated_by (never written) |

### Security, backup, monitoring

- **Security:**
  - Session cookie with `HttpOnly`, `Secure`, `SameSite=Lax`; web and api share one domain through the `web` container ([ADR-014](../decisions/ADR-014-production-deployment.md)). The admin app and its API calls share another, so each host has its own session cookie ([ADR-089](../decisions/ADR-089-admin-access.md)).
  - Rate limiting on sign-in, sign-up, and AI endpoints.
  - Only ports 80 and 443 are open; PostgreSQL is reachable only on the internal Docker network.
  - The admin host is open to the internet as the main site is: account sign-in and the admin role protect it ([ADR-104](../decisions/ADR-104-admin-through-host-nginx.md)).
  - A disabled account can open no session, and every admin action is recorded ([ADR-087](../decisions/ADR-087-disabled-users-and-audit.md)).
- **Backup:**
  - Nightly `pg_dump`, encrypted, pushed to S3 storage outside the VPS.
  - Keep 7 daily, 4 weekly, and 6 monthly copies.
  - Run a test restore once a month.
- **Monitoring:**
  - JSON logs with pino; never log money amounts or quick-add input text.
  - Error tracking with Sentry or GlitchTip.
  - Uptime Kuma checks `/api/health`.
  - Track latency and error rate per AI provider.

### Roadmap

| Phase | Spec | Done when |
| --- | --- | --- |
| 1. Foundation and bookkeeping | [phase-1-foundation.md](phase-1-foundation.md) | Used daily by its author on a local machine; tests and build pass |
| 2. AI quick add | [phase-2-ai-quick-add.md](phase-2-ai-quick-add.md) | Slices 1–6 and 8 meet their acceptance criteria; no accuracy target ([ADR-030](../decisions/ADR-030-no-ai-evaluation.md)) |
| 3. Financial planning | [phase-3-financial-planning.md](phase-3-financial-planning.md) | The user accepts it after trying the calendar-month budget |
| 4. Features for opening to others | [phase-4-public-launch.md](phase-4-public-launch.md), requirements 1–3 | Statement import, PWA, and account and data features pass the checks that need no server |
| Last: deployment and opening to others | [phase-2-first-deployment.md](phase-2-first-deployment.md) and [phase-4-public-launch.md](phase-4-public-launch.md), requirements 4–5 | Running on the VPS with backups; 5 trial users for 1 month with no data loss |

Features are built first and verified on a local machine; deployment comes last ([ADR-015](../decisions/ADR-015-feature-first-delivery-order.md)).

The [admin portal](admin-portal.md) is outside these phases: the user approved it on 2026-12-10, beside phase 3.

## Acceptance criteria

- **AC-1:** The deployment stage, the last row of the roadmap, ends with a version that runs on the VPS via `docker compose up`.
- **AC-2:** No business-data query skips `workspace_id`; a test checks that workspace A cannot read workspace B's data. The one exception for requests is the admin routes' count of memberships ([ADR-089](../decisions/ADR-089-admin-access.md#queries-across-workspaces)).
- **AC-3:** The nightly backup runs and a restore has been tested successfully at least once before opening to others.

## Out of scope

- Native iOS/Android apps.
- Automatic bank sync (open banking).

## Open decisions

- Domain name and VPS provider (at least 2 vCPU and 4 GB RAM).
- Statement import: which bank to start with.
- Whether to supply a default AI key to users who have none.
- Privacy policy and terms: public sign-up is open from the first deployment without them ([ADR-014](../decisions/ADR-014-production-deployment.md)); phase 4 adds them.
