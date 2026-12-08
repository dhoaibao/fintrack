# ADR-013: Workspace isolation and deferred row-level security

- Status: Accepted
- Date: 2026-11-28
- Supersedes: —

## Context

[ADR-002](ADR-002-money-and-tenancy.md) asks for two things: a repository layer that adds `workspace_id` to every query automatically, and PostgreSQL Row-Level Security (RLS) as a second line of defense. Neither is built. Phase 1 shipped this way without an ADR. This ADR defers that part of ADR-002; it does not reverse it. The RLS facts used below come from the [RLS reference](../references/postgresql-row-level-security.md); nothing described there was run.

## Decision

### RLS is deferred, with a deadline

[ADR-060](ADR-060-deploy-with-ghcr.md) sets this deadline aside for the first deployment. The work is still open.

On 2026-11-28, RLS was deferred. **It must be implemented, with its isolation test passing, before the first VPS deployment** ([Phase 2: First deployment](../specs/phase-2-first-deployment.md)).

RLS here means all of:

- an application role that does not own the tables, lacks `BYPASSRLS`, and is not a superuser;
- `FORCE ROW LEVEL SECURITY`, with row-level security enabled;
- policies on `workspaces`, `workspace_members`, `wallets`, `categories`, `transactions`, and `transaction_splits`.

These are the business tables that exist today. ADR-002 covers every business table, so one added later should need a policy too (inference).

#### The isolation test

Before the first deployment, tests must show that rules 1 and 2 hold, whichever role split is chosen. They use the kind of login the deployed API uses: a login role with the same attributes, role memberships, and privileges. This ADR sets rules rather than test cases, because the role split and the access for lookups that run before a workspace is known are not designed yet.

**Rule 1: isolation.** What the API's login can reach in the six tables is limited by what the database has been told. This holds for every statement the login is allowed to run, with no application filter, including through a view or a function that bypasses the policies.

| The database has been told | Rows the login may read, insert, change, or delete |
| --- | --- |
| Nothing, also on a connection that has just run a scoped transaction | None |
| Only the user, through a setting or a function argument | At most those of that user's workspaces |
| A workspace, with or without a user | At most those of that workspace |

Policies do not cover `TRUNCATE` ([RLS reference](../references/postgresql-row-level-security.md)), so the login must not be able to truncate these tables. The tests tell the database about a user or a workspace through the code the API itself uses, not through SQL of their own.

**Rule 2: legitimate access.** Over HTTP, with that login and the API's normal guard and services:

- every route in [ADR-012](ADR-012-workspace-routing.md) still works for a member of the workspace. Another user gets the error outcomes of ADR-012, and their `GET /api/workspaces` does not list the workspace;
- the personal workspace bootstrap still works: at sign-up, on `GET /api/workspaces` when the workspace is missing, and when calls for one user run concurrently. The sign-up hook only logs a failure, so the sign-up case is checked before any call that would create the workspace again.

**Rule 3: test cases and review.** The change that implements RLS turns rules 1 and 2 into test cases in its own spec, for the role split and lookup design that it chooses. That spec and its tests get independent review. Those tests are the isolation test that the deadline above refers to.

### Protection until then

- **`WorkspaceGuard`** checks that the caller is a member of the workspace in the path ([ADR-012](ADR-012-workspace-routing.md)).
- **Hand-written filters:** a query for one workspace's data filters by `workspace_id` (by `id` on `workspaces`). Lookups that find a user's workspaces filter by user id. Nothing enforces the filter: a query that leaves it out is not stopped.
- **Composite `(workspace_id, id)` foreign keys** keep a transaction's wallet, target wallet, and category, a split's transaction, and a category's parent in the same workspace (`transaction.schema.ts`, `category.schema.ts`). They limit what a row can reference, not what a query can read or change.
- **`apps/api/test/integration/transaction-isolation.int-spec.ts`** checks over HTTP that another user cannot read or change a workspace's bookkeeping data. It covers only the cases it lists.

`runInWorkspace` already sets `app.workspace_id` for its transaction. Nothing reads it yet.

### Automatic scoping is deferred too

The repository layer of ADR-002 is not built: services query through Drizzle directly and write each filter themselves. It is deferred under the same deadline, and is to be built as the way scoped reads are delivered.

### Prerequisites

| Prerequisite | Status |
| --- | --- |
| `runInWorkspace` gives the connection back when `BEGIN` fails, and a connection that drops while it is held does not crash the process | Done in commit `70225ca`, on `drizzle-orm` 0.45.4. See "connection handling" in `apps/api/test/integration/workspace-scope.int-spec.ts` |
| Reads of business data run in workspace-scoped transactions | Open. The bookkeeping writes and the workspace bootstrap already use `runInWorkspace` |
| The application runs as its own role | Open |
| The membership lookups and the bootstrap work under the policies, with access limited as rule 1 requires | Open |

Scoped queries stay on `runInWorkspace`, which checks out its own connection. That workaround can go only if Drizzle both releases the connection after a failed `BEGIN` and handles errors on a checked-out connection.

### Role split

This ADR does not choose between these:

- the application connects as the non-owner role through its own connection URL, apart from the one that runs migrations;
- each scoped transaction switches to that role with `SET LOCAL ROLE`, from a login role that is not a superuser, does not own the tables, and lacks `BYPASSRLS`. Queries outside such a transaction run as the login role, so the policies have to bind that role as well.

Rejected: `SET LOCAL ROLE` while the application still connects as a superuser. Any query outside such a transaction would bypass RLS.

## Consequences

- Until RLS is in place, one query without its filter can expose or change another workspace's data. The layers above do not prevent that.
- The first VPS deployment waits for this work.
- Implementing RLS affects:

| Area | Where | Effect |
| --- | --- | --- |
| API reads | `createPool` in `database.module.ts` (one pool, on `DATABASE_URL`); `TransactionService` `get`, `list`, `listInUtcRange`; `WalletService.listWithBalances`; `TransactionLedgerService`; `CategoryService.listOrdered`; `WorkspaceAccessService.getTimezone`; `WorkspaceService.getForMember` | These run on the global `db`, without the workspace setting, so each has to move into a scoped transaction, which adds round trips. `OverviewService.getOverview` runs reads in `Promise.all`, including `listWithBalances`, which has its own. `runInWorkspace` refuses to nest, so they have to share one transaction and therefore one connection; they would no longer run in parallel (inference) |
| Connecting role | `POSTGRES_USER: fintrack` in `infra/docker-compose.dev.yml` | Probably a superuser, going by how the `postgres` image creates this user (not checked). Superusers bypass RLS even with `FORCE`, hence the role split |
| Guard and `GET /api/workspaces` | `WorkspaceAccessService.isMember`; `WorkspaceService.listForUser`; the first lookup in `ensurePersonalWorkspace` | `isMember` runs before access is established. The other two look up by user, with no workspace id, as does the count of owned workspaces in `WorkspaceService.create` ([ADR-082](ADR-082-redesign-workspaces.md)), which runs in the transaction of the new workspace. All three need access that rule 1 allows, such as a policy keyed by a user setting or a `SECURITY DEFINER` function limited to one user. Rule 1 rules out exempting a whole table from the policies |
| Bootstrap | `WorkspaceService.ensurePersonalWorkspace` | When another call created the workspace first, the transaction reads that row while its setting holds the unused candidate id. A policy that follows rule 1 hides the row in that state (inference), so the bootstrap has to read it another way. The concurrent case in `workspace-bootstrap.int-spec.ts` is aimed at this path, but could show the problem only when the policies apply to its connection |
| Better Auth | `createAuth` (`drizzleAdapter(db)`) | It queries through the global `db`, so its tables stay outside RLS. Its sign-up hook calls `ensurePersonalWorkspace` and only logs a failure, so a policy that breaks the bootstrap would not fail the sign-up |
| Worker and pg-boss | `QueueService` | pg-boss connects with `DATABASE_URL`; the worker runs no business queries. pg-boss is understood to create its own schema (library behaviour, not checked), so its role needs the rights for that |
| Migrations | `runMigrations`; the `migrate` function of Drizzle 0.45.4 | Pending migrations run in one transaction. A role belongs to the whole PostgreSQL cluster, not to one database (general PostgreSQL behaviour, not checked here), so a migration that creates it must tolerate an existing one. `FORCE` is expected to need custom SQL (inference in the reference). If the migration role owns the tables and is neither a superuser nor has `BYPASSRLS`, `FORCE` also applies the policies to its data changes (inference from the reference) |
| Integration tests | `apps/api/test/integration/support/global-setup.ts` | The tests use the role in `DATABASE_URL`. If it is a superuser, they bypass RLS, so the isolation test needs a login of its own, set up like the deployed API's. The role outlives each dropped test database, and parallel runs that create it could race (inference) |
| Browser e2e | `apps/e2e/src/api-server.ts` | It creates and migrates its own database and sets `DATABASE_URL` for the API, so the application role's connection has to be set up there too |
| Runbook | [Run local development](../runbooks/run-local-dev.md) | The database setup, migration, and test steps need the new role |
