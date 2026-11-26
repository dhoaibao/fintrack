# Better Auth with NestJS

- Source:
  - https://better-auth.com/docs/integrations/nestjs
  - https://better-auth.com/docs/adapters/drizzle
  - https://better-auth.com/docs/concepts/session-management
  - https://better-auth.com/docs/authentication/email-password
  - https://github.com/ThallesP/nestjs-better-auth (README on `master`; issues at `/issues/<number>`)
  - https://unpkg.com/@thallesp/nestjs-better-auth@2.8.0/dist/index.mjs
  - https://registry.npmjs.org/better-auth (and the other packages named below)
- Retrieved: 2026-11-26
- Version: `better-auth` 1.7.28 (2026-11-24); `@thallesp/nestjs-better-auth` 2.8.0 (2026-09-03); `@better-auth/drizzle-adapter` 1.7.28
- Tested in this repo: 2026-11-26, [`better-auth-compat.e2e-spec.ts`](../../apps/api/test/better-auth-compat.e2e-spec.ts)

## Summary

Better Auth integrates with NestJS through the community-maintained `@thallesp/nestjs-better-auth` package. Version 2.8.0 declares NestJS 12 support. It has open reports that affect authorization, database hooks, and test setup. A trial in this repo passed on NestJS 12 and reproduced the authorization report (#182). The other reports were not reproduced. [Observed in this repo](#observed-in-this-repo) separates what was run from what was only read.

## Key facts

### Observed in this repo

Run on 2026-11-26 with Node.js 24.19.0, TypeScript 6.0.3, Vitest 5.1.1 with `unplugin-swc` 2.0.0, NestJS 12.6.0 on Express, `better-auth` 1.7.28, and `@thallesp/nestjs-better-auth` 2.8.0. The database was Better Auth's memory adapter, so Drizzle was not exercised.

- The module boots on NestJS 12, and `pnpm peers check` reports no peer dependency issue.
- With `setGlobalPrefix('api')` and `basePath: '/api/auth'`, `GET /api/auth/ok` returns 200 and `GET /api/api/auth/ok` returns 404. Calling `setGlobalPrefix` without options after module creation kept the auth routes working.
- With `bodyParser: false`, JSON is parsed on other routes and email sign-up works. URL-encoded bodies were not tested.
- The global guard also covers `/api/health`: anonymous requests get 401 until the route is marked public.
- Vitest with `unplugin-swc` resolves constructor injection that relies on decorator metadata.
- **#182 reproduced.** With `@OptionalAuth()` plus `@Roles`, `@OrgRoles`, or `@UserHasPermission`, an anonymous request gets 200 and a signed-in user without the role or permission gets 403. Without `@OptionalAuth()`, `@Roles` returns 401 and 403 as expected (`@OrgRoles` and `@UserHasPermission` were not tested alone).

Read in `dist/index.mjs` of 2.8.0, not exercised by a test:

- `AuthGuard` calls `getSession` before it checks for `@AllowAnonymous()`.
- `@AllowAnonymous()` returns before the role and permission checks, even for signed-in users. Both it and `@OptionalAuth()` are read from the handler and the class, so a class-level decorator also disables the checks declared on that class's methods.
- An array `trustedOrigins` calls `enableCors` for the whole app.

### Compatibility

- Peer ranges: `@nestjs/core` and `common` `^11.1.6 || ^12.0.0`; `better-auth` `>=1.5.0 <2.0.0`; `express` `^5.1.0` (optional); `typescript` `^5.9.2 || ^6.0.0`.
- The package is ESM-only, with no `require` export.
- The Better Auth docs say Fastify support is in beta. The package README that was retrieved does not say so.

### Setup

- `AuthModule.forRoot({ auth })`; decorators `@Session()`, `@AllowAnonymous()`, `@OptionalAuth()`. `AuthGuard` is registered globally by default; `disableGlobalAuthGuard: true` turns that off.
- Create the app with `NestFactory.create(AppModule, { bodyParser: false })`. The library re-adds JSON and URL-encoded parsers for other routes. Nest's `rawBody: true` then has no effect; use `bodyParser.rawBody` in `forRoot`.
- The base path comes from `auth.options.basePath` (default `/api/auth`) and is matched as an absolute path. The Nest global prefix is not applied to it.
- Version 2.8.0 adds the base path to the global prefix exclude list. Inference to test: a later `setGlobalPrefix(..., { exclude })` call may replace that list.
- The auth handler is mounted with `httpAdapter.use`. Inference: Nest guards, pipes, and throttling do not cover the auth endpoints.
- A function-based `trustedOrigins` throws unless `disableTrustedOriginsCors` is set.

### Sessions, email, and database

- By default a cookie holds the session token and sessions are stored in the `session` table. They expire after 7 days (`updateAge` 1 day).
- With `secondaryStorage`, sessions go there instead unless `storeSessionInDatabase: true`. The cookie cache is opt-in when a database is configured.
- Email verification: implement `emailVerification.sendVerificationEmail` and set `emailAndPassword: { enabled: true, requireEmailVerification: true }`. Password reset needs `emailAndPassword.sendResetPassword`.
- With required verification or `autoSignIn: false`, sign-up returns the same 200 response for an existing email; `onExistingUserSignUp` is the notification hook. The documentation examples do not await the email send.
- Drizzle: `drizzleAdapter(db, { provider: 'pg' })`. Peer `drizzle-orm` is `^0.45.2 || >=1.0.0-rc.1 <2.0.0`. The default import targets Relations v1 (0.45); the `/relations-v2` subpath is for 1.0. Generate the schema with `npx auth@latest generate`, then use drizzle-kit.

### Open reports

These are reporters' claims. Only #182 was reproduced here. Only the 40 most recently updated issues and pull requests were reviewed; no open title among them was about NestJS 12.

| Issue | Report |
| --- | --- |
| #182 (security) | On `@OptionalAuth()` routes, anonymous requests skip the role, organization, and permission decorators and get 200, while a signed-in non-admin gets 403. |
| #184 | The database hook wrapper drops `false` and `{data}` results, so an intended abort does not happen. |
| #189 | The ESM-only build breaks the default Jest setup of CommonJS apps. |
| #159 | `@AllowAnonymous()` routes still call `getSession` and query the database. |
| #185 | On Express, CORS from `trustedOrigins` applies to all routes, although the README says auth routes. |

### Maintenance

The repository is not archived. The last commit was on 2026-11-03, with releases in April, May, July, and September 2026. `master` has changes that are not yet released.

## Implications for this repo

- Use the Express adapter for `apps/api` ([ADR-001](../decisions/ADR-001-tech-stack.md)).
- Pin the package version and keep the integration thin, behind a dedicated service, so it can be replaced with Passport + JWT if maintenance stops. Mounting Better Auth's Node handler directly is another possible fallback that was not evaluated.
- Enforce workspace authorization in this app's own guard, with tests that expect refusal.
- **Rule:** never combine `@OptionalAuth()` with role, organization, or permission decorators. Do not combine `@AllowAnonymous()` with them either, and do not put either decorator on a class whose methods need those checks. The compatibility test asserts the #182 behavior, so a failure there after an upgrade means this rule needs another look.
- When the real app adopts the module, mark `/api/health` public and decide whether the `getSession` call on public routes is acceptable (#159).
- Do not rely on a database hook to abort a write while #184 is open.
- Keep `basePath` as `/api/auth`.
- [Architecture](../specs/architecture.md) requires rate limiting on sign-in and sign-up. Verify how those endpoints are limited, since Nest throttling may not reach them. Better Auth's own rate limiting was not researched.
- The trial covered the `/api` prefix, #182, the body parser, and the test runner. CORS was not tested.
- Not checked: the `sendOnSignUp` and `sendOnSignIn` defaults, and Google account linking.
