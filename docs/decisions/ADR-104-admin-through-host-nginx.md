# ADR-104: The admin host runs through the host nginx, without Cloudflare Access

- Status: Accepted
- Date: 2026-12-24
- Supersedes: in [ADR-088](ADR-088-admin-tunnel.md), the tunnel, `cloudflared`, the `admin-edge` network, and the client address taken from `CF-Connecting-IP`; in [ADR-089](ADR-089-admin-access.md), Cloudflare Access in front of the admin host

## Context

ADR-089 and ADR-088 put Cloudflare Access and a Cloudflare Tunnel in front of the admin app, beside its own sign-in and role check. On 2026-12-24, with the admin app not yet switched on in production, the user chose to drop both: the admin app is an ordinary page that needs an account to sign in. They kept it a separate app on its own host name, and accepted that its sign-in page is open to the internet.

## Decision

- The path is the main site's: browser → Cloudflare proxy → host nginx → `admin` on `127.0.0.1:ADMIN_PORT` (8081 by default) → `api`. `admin.<DOMAIN>` has a proxied DNS record and is covered by the origin certificate.
- The `admin` service stays under the Compose profile `admin`, off until `ADMIN_ORIGIN` and `COMPOSE_PROFILES=admin` are set. There is no `cloudflared` service, `admin-edge` network, or tunnel token.
- The host site is [`infra/nginx/fintrack-admin.conf.example`](../../infra/nginx/fintrack-admin.conf.example), a file of its own, so removing its link closes the way in at once. It logs no request, because a user search holds names and email addresses.
- The client address is the `X-Forwarded-For` that the host nginx overwrites, as for the main site. The host nginx passes a caller's own headers on, so the admin container no longer reads `CF-Connecting-IP`. The host site overwrites that header too, which keeps an admin image from before this decision safe after a rollback.
- Access to the admin app is the account's email and password, and the admin role.

What stands from ADR-088 and ADR-089: the separate app and its host-only session cookie, the guard with its `Origin` and `Sec-Fetch-Site` checks, the routes that the admin nginx passes on, no query string in a log, the security headers, and the main site's 404 for `/api/admin`.

### Rejected

- **Cloudflare Access in front of the host nginx:** a caller who knows the server's address passes it by, and the user does not want the second sign-in.
- **An address allowlist or a client certificate:** more for the operator to set up and keep.
- **A route in the main app:** it shares the cookie and the origin, and the user chose a separate app.
- **The admin service always on:** every deploy would take one more port on a shared host, before `ADMIN_ORIGIN` lets anyone sign in.

## Consequences

- Anyone can reach the admin sign-in page, also through the server's own address. The password, the role check, and the sign-in rate limit are what protect it, and there is no two-factor sign-in. The main site already takes sign-ins for the same accounts through the same API.
- The operator adds a DNS record, an nginx site, and the environment values ([deploy runbook](../runbooks/deploy-production.md#enable-the-admin-app)). A certificate that names only `<DOMAIN>` has to be replaced.
- `infra/smoke-test.sh` publishes the admin port and checks which address is counted. The host nginx site is not run by any check.
- A server that ran the tunnel loses `cloudflared` at the next deploy, which removes orphans. The tunnel, its DNS record, and the Access application are removed by hand.
