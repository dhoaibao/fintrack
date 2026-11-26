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

## Summary

Better Auth integrates with NestJS through the community-maintained `@thallesp/nestjs-better-auth` package. Version 2.8.0 declares NestJS 12 support. It has open reports that affect authorization, database hooks, and test setup. Nothing here was installed or run, and the reports were not reproduced.

## Key facts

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

These are reporters' claims, not reproduced. Only the 40 most recently updated issues and pull requests were reviewed; no open title among them was about NestJS 12.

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
- Enforce workspace authorization in this app's own guard, with tests that expect refusal. Do not combine `@OptionalAuth()` with role, organization, or permission decorators.
- Do not rely on a database hook to abort a write while #184 is open.
- Keep `basePath` as `/api/auth`.
- [Architecture](../specs/architecture.md) requires rate limiting on sign-in and sign-up. Verify how those endpoints are limited, since Nest throttling may not reach them. Better Auth's own rate limiting was not researched.
- Check what `/api/health` does to the database if it relies on `@AllowAnonymous()`.
- Before building on the package, test it with NestJS 12 in a small trial: the `/api` prefix, the #182 case, CORS, and the test runner.
- Not checked: the `sendOnSignUp` and `sendOnSignIn` defaults, and Google account linking.
