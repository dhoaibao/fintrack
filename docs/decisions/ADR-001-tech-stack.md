# ADR-001: Technology stack and deployment

- Status: Accepted
- Date: 2026-11-26
- Supersedes: —

## Context

FinTrack serves multiple registered users and is self-hosted on one VPS. The backend is required to be separate from the frontend. The frontend was settled during design: React + shadcn/ui (customized) + Tailwind CSS + Lucide. Web and api need to share schemas and data types so that forms, the API, and AI results use a single definition.

## Decision

- **Monorepo:** pnpm workspaces (superseded by [ADR-100](ADR-100-bun-package-manager.md): Bun) + Turborepo.
  - `apps/web`, `apps/api`.
  - `packages/shared`, `packages/ui`, `packages/config`.
  - `infra/`.
- **Frontend:** React 19 + Vite + TanStack Router + TanStack Query; PWA for mobile.
- **Backend:** NestJS 12, Express adapter. api and worker share one image with different start commands.
- **Validation:** shared Zod schemas, through NestJS 12 Standard Schema.
- **Data:** PostgreSQL + Drizzle ORM, SQL migrations.
- **Auth:** Better Auth, sessions stored in the database, integrated through `@thallesp/nestjs-better-auth`.
- **Background jobs:** pg-boss, running on the same PostgreSQL.
- **Infrastructure:** Docker Compose on the VPS; Caddy as reverse proxy and for TLS (superseded by [ADR-014](ADR-014-production-deployment.md)).
- **CI/CD:** GitHub Actions → GHCR → deploy over SSH.
- **Testing:** Vitest (unit), Playwright (e2e). Since [ADR-102](ADR-102-bun-test.md), `bun test` replaces Vitest.

## Consequences

- One language across the whole system; Zod schemas are the single source of truth for DTOs.
- Express is chosen because the Better Auth integration package for NestJS is community-maintained and supports Fastify only in beta. Switching to Fastify requires a new ADR.
- Drizzle is chosen because it is close to SQL and makes reporting queries easy to write. Prisma 8 was still a release candidate, so it was not chosen.
- pg-boss removes the need for Redis. Under heavy load, a new ADR can move to BullMQ + Redis.
- References:
  - [nestjs-12](../references/nestjs-12.md)
  - [better-auth-nestjs](../references/better-auth-nestjs.md)
  - [drizzle-vs-prisma](../references/drizzle-vs-prisma.md)
