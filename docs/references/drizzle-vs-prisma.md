# Drizzle vs. Prisma (2026)

- Source:
  - https://registry.npmjs.org/drizzle-orm (and `drizzle-kit`, `prisma`, `@prisma/client`)
  - https://orm.drizzle.team/docs/upgrade-v1
  - https://orm.drizzle.team/docs/v0-v1-changes
  - https://orm.drizzle.team/docs/column-types
  - https://www.prisma.io/docs/orm/release-status
  - https://makerkit.dev/blog/tutorials/drizzle-vs-prisma (third-party commercial blog)
  - https://api.npmjs.org/downloads/point/last-week/drizzle-orm (and the other packages named below)
  - https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
- Retrieved: 2026-11-26
- Version: see the table below

| Package | npm tags and dates |
| --- | --- |
| `drizzle-orm` | `latest` 0.45.4 (2026-10-08); `rc` 1.0.0-rc.6 (2026-11-20) |
| `drizzle-kit` | `latest` 0.31.11 (2026-09-21); `rc` 1.0.0-rc.6 (2026-11-20) |
| `prisma` | `latest` 8.0.0-rc.35 (2026-11-23); `prev` 7.10.1 |
| `@prisma/client` | `latest` 7.10.1 (2026-10-15) |

## Summary

Drizzle 0.45 is the stable line and 1.0 is a release candidate. The older `beta` tag is not the newest prerelease. Prisma 7 is stable and Prisma 8 is a release candidate. A plain `npm i prisma` installs the Prisma 8 release candidate.

## Key facts

- Drizzle: TypeScript schema, SQL-like query builder plus a relational query API, SQL migrations. Claims that it is lightweight come from the vendor and Makerkit and were not measured.
- Prisma 7: its own schema language and a generated client.
- Prisma 8 works differently: its CLI does not read `schema.prisma` and has no `generate`, `migrate dev`, or `db push`. Some features were not yet available, including `$extends` and most nested writes. What replaces the schema language was not checked.
- npm downloads for 2026-11-18 to 2026-11-24 (a proxy for popularity): `drizzle-orm` 48.7M, `prisma` 25.7M, `@prisma/client` 24.1M, `typeorm` 7.4M, `sequelize` 4.3M. Not every ORM was checked.
- PostgreSQL `bigint`: `mode: 'number'` returns a `number`, which the docs suggest only for values below 2^53; `mode: 'bigint'` returns a `bigint`. `JSON.stringify` throws on a `BigInt` unless a `toJSON` method exists.
- Selected 1.0 breaking changes relevant to PostgreSQL:
  - Relational Queries v2 with `defineRelations`; an explicit `undefined` in its filters throws.
  - Migrations move to one folder each, `journal.json` and `drizzle-kit drop` are removed, and `drizzle-kit up` converts the history. The migrator applies every missing migration.
  - A new casing API replaces `drizzle({ casing })`.
  - `.array()` can no longer be chained, and `generatedAlwaysAs` accepts SQL only.
  - `.enableRLS()` is deprecated in favor of `pgTable.withRLS()`.
  - `push` and `pull` manage all schemas by default.
  - `withReplicas` no longer routes reads to replicas automatically.

## Implications for this repo

- Use Drizzle with PostgreSQL ([ADR-001](../decisions/ADR-001-tech-stack.md)): financial reports need aggregate queries that can be controlled. Pin `drizzle-orm` to `^0.45.2` or a later 0.45 release, which the [auth adapter](better-auth-nestjs.md) accepts.
- The current Drizzle docs mix in 1.0 syntax. Check that an example applies to 0.45 before using it.
- Moving to 1.0 changes relations and migration history. If it brings breaking changes, upgrade through an ADR.
- Choose the `bigint` mode for money during phase 1 ([ADR-002](../decisions/ADR-002-money-and-tenancy.md)). With `bigint` mode, convert values explicitly at the API boundary, for example to strings.
- Not checked: aggregate return types, `bigint` mode differences specific to 0.45, and OpenAPI conversion of `z.bigint()`.
- For tenant isolation, see [PostgreSQL Row-Level Security](postgresql-row-level-security.md).
