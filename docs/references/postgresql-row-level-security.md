# PostgreSQL Row-Level Security

- Source:
  - https://www.postgresql.org/docs/current/ddl-rowsecurity.html
  - https://www.postgresql.org/docs/current/sql-set.html
  - https://www.pgbouncer.org/features.html
  - https://orm.drizzle.team/docs/rls
- Retrieved: 2026-11-26
- Version: PostgreSQL `current` documentation at retrieval; the Drizzle page shows 1.0 syntax

## Summary

Row-Level Security (RLS) can restrict rows by tenant, but some roles and checks bypass it, and the tenant setting has to be scoped to a transaction. Nothing here was run.

## Key facts

- Superusers and roles with `BYPASSRLS` always bypass RLS. Table owners normally bypass it unless `FORCE ROW LEVEL SECURITY` is set.
- With RLS enabled and no policy, access to rows is denied. `TRUNCATE` and `REFERENCES` are not subject to RLS.
- Unique, primary key, and foreign key checks always bypass RLS.
- `SET LOCAL` lasts only for the current transaction; outside one it warns and has no effect.
- A committed session-level `SET` stays on the connection. PgBouncer lists `SET/RESET` as never supported in transaction pooling mode.
- Drizzle has `pgPolicy` and `pgRole`; drizzle-kit manages roles only when `entities.roles` is set. On 0.45, RLS is enabled with `.enableRLS()`.
- The Drizzle examples call `set_config(..., TRUE)` inside `db.transaction`, but insert values with `sql.raw`. That is an injection risk; do not copy it.

## Implications for this repo

These apply to the second line of defense in [ADR-002](../decisions/ADR-002-money-and-tenancy.md). They are inferences from the facts above and are untested.

- Run the app as a role that does not own the tables and lacks `BYPASSRLS`, separate from the migration role, and set `FORCE ROW LEVEL SECURITY`. The Drizzle RLS page showed no `FORCE` option, so expect a custom SQL migration.
- Set the tenant inside the transaction with a bound parameter, then run every tenant query on that transaction, never on the global `db`:

  ```ts
  await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
  ```

- Because key checks bypass RLS, consider composite keys that include `workspace_id`.
- Better Auth's own queries will not set the tenant setting, so decide how its tables are treated.
- Test that one workspace cannot read or change another's rows while connected as the application role.
