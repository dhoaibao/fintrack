# ADR-089: A separate admin app with its own guard

- Status: Accepted; Cloudflare Access is superseded by [ADR-104](ADR-104-admin-through-host-nginx.md), the rest stands
- Date: 2026-12-10
- Supersedes: in [the architecture](../specs/architecture.md), that every request reaches the API through the one `web` container; and, for the admin routes only, that every query is scoped by `workspace_id`

## Context

FinTrack had no way to see its accounts or to stop one from signing in. The [admin portal spec](../specs/admin-portal.md), approved on 2026-12-10, adds that for the person who runs the instance. On the same day the user chose a separate app on its own subdomain, with email and password sign-in and Cloudflare Access in front of it.

## Decision

### Role

- `users.role` is `user` or `admin`. A command in the `api` image makes the first admin; admins grant and revoke the role in the admin app.
- Grant, revoke, disable, and enable each run in one transaction under one advisory lock, which re-checks the actor and the target. At least one admin always remains.

### Guard and plugin

- The admin routes are our own, under `/api/admin/*`, with our own guard. It reads role, disabled state, and email verification from the database on every request, and uses no `@OptionalAuth`, `@AllowAnonymous`, or package role decorator ([Better Auth with NestJS](../references/better-auth-nestjs.md#implications-for-this-repo)).
- The Better Auth admin plugin is installed for its columns and its sign-in blocking only. All its `/admin/*` HTTP paths are disabled.
- With the plugin's extra user fields, `customSyntheticUser` keeps the answer to a sign-up with an existing email the same as for a new one.
- There is no impersonation and no user deletion.

### Topology

- `apps/admin` is its own app, image, and compose service under the `admin` profile, served on `admin.<DOMAIN>`. Its nginx proxies `/api/auth/` and `/api/admin/` only; `web` refuses `/api/admin/`.
- The session cookie is host-only, so the two apps never share a sign-in. `ADMIN_ORIGIN` joins the trusted origins; `BETTER_AUTH_URL` does not change.
- The two hosts are the same site, so `SameSite=Lax` does not stop the main app from sending a request with the admin cookie. The guard requires `Origin` equal to `ADMIN_ORIGIN` on a POST, and refuses any `Sec-Fetch-Site` other than `same-origin`.
- Sign-in on the admin host is email and password only. Google returns to the `BETTER_AUTH_URL` host, so a sign-in started on the admin host would not sign it in.
- With `ADMIN_ORIGIN` unset, the admin routes serve nothing.

### Queries across workspaces

The admin routes read `users`, `sessions`, and `accounts` for all users, and count each user's `workspace_members` rows through the workspace module. These queries are not scoped by `workspace_id`. They read no business table.

### Rejected

- **The plugin's own endpoints:** authorization would sit outside the Nest guards, and the user list would return whole rows.
- **A route or a Settings page in the main app:** the user chose a separate app.
- **A path on the main domain:** it shares the cookie and the origin, so a script flaw in the main app would reach the admin routes.
- **A cookie shared across subdomains:** it widens the session cookie to every subdomain of the zone.
- **CORS calls from the admin host to the main API:** CORS is off on purpose.
- **An environment list of admin ids:** each change needs a new deploy.

### The routes

- The guard answers 404 while `ADMIN_ORIGIN` is unset, after the global sign-in check, so an anonymous request still gets 401.
- The list is newest first, 50 to a page; the cursor is the id of the last account. The search takes a part of a name or an address, in any case, with no accent folding.
- All five actions run under the one advisory lock, signing out everywhere included.
- A refused rule answers 409. A request that would change nothing answers 200 and writes no audit row.
- The first-admin command needs `DATABASE_URL` alone and prints ids, never the address.

## Consequences

- The operator adds a DNS record, an origin certificate, an nginx site, three environment values, and a Cloudflare Access policy ([deploy runbook](../runbooks/deploy-production.md#enable-the-admin-app)).
- An admin who has only Google sign-in has to set a password first, through the password reset, which gives such an account one.
- `apps/admin` copies a few small pieces of `apps/web`, which can drift.
- A rollback to a release without the admin image needs the `admin` profile switched off first.
- Read in Better Auth 1.7.28 and covered by tests: `banned` refuses every new session but ends none, so disabling has to delete the sessions itself; `disabledPaths` closes the plugin's HTTP routes but not server-side calls; and the session cookie has no `Domain`.
- `ADMIN_ORIGIN` is a trusted origin so that the admin app can sign in. From it, the auth routes serve email sign-in, sign-out, and get-session only, and a sign-up, reset, or verification request whose link would lead to it is refused (the user's choice on 2026-12-10).
