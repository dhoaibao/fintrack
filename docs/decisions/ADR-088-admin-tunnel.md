# ADR-088: The admin host is reached only through a Cloudflare Tunnel

- Status: Accepted; the tunnel and its client address are superseded by [ADR-104](ADR-104-admin-through-host-nginx.md), the admin nginx's routes and logs and the main site's 404 stand
- Date: 2026-12-10
- Supersedes: in [ADR-089](ADR-089-admin-access.md), the origin certificate and the nginx site that the operator adds; for the admin host only, the request path that [ADR-060](ADR-060-deploy-with-ghcr.md) point 8 keeps

## Context

ADR-089 put Cloudflare Access in front of `admin.<DOMAIN>`, which would have run through the host nginx like the main site. A caller who knows the server's address could then ask that nginx for the admin host and never meet Access. The role check and the password would still hold. On 2026-12-10 the user was offered a tunnel, a client certificate between Cloudflare and the nginx, a check of the Access token in the API, and leaving the gap, and chose the tunnel. They also confirmed that `<DOMAIN>` is the root of the Cloudflare zone, so the free edge certificate covers `admin.<DOMAIN>`.

## Decision

### The path

- A Cloudflare Tunnel, managed in the dashboard, leads `admin.<DOMAIN>` to `http://admin:8080` with **Protect with Access** on, so `cloudflared` itself refuses a request without a valid Access token.
- No DNS record points the admin host at the server, the host nginx has no site for it, and no admin port is published.
- `cloudflared` is a Compose service under the `admin` profile, with a pinned image. It connects over HTTP/2: over its default, QUIC, it logs the full address of a request that it cannot deliver, query included, and a user search holds names and email addresses. Read in the source of 2026.12.0, not observed. Its token is `CLOUDFLARE_TUNNEL_TOKEN` in `ENV_FILE`, which only that service receives.
- The network `admin-edge` holds `admin` and `cloudflared` alone. `admin` also joins the default network to reach `api`; `cloudflared` does not, so it reaches neither the API nor the database.

### The admin nginx

- It passes on email sign-in, sign-out, get-session, and `/api/admin/`, each only when the path arrives as written. Every other path under `/api`, in any letter case, is 404. It accepts GET, HEAD, and POST.
- It sends the API one client address, taken from `CF-Connecting-IP`. `X-Forwarded-For` can hold what the caller sent.
- Its access log holds no query string, and its error log only what is critical, because a user search holds names and email addresses.
- It sends the headers of `web`, and no Content-Security-Policy, as ADR-060 point 9.

### The main site

`web` answers 404 for `/api/admin` itself, in any letter case or encoding. nginx matches the cleaned path while the API matches the path as sent and ignores case, so both forms are checked.

### Rejected

- **A client certificate between Cloudflare and the host nginx:** no new service, but it shows only that Cloudflare forwarded the request, and the certificate has to be renewed.
- **Checking the Access token in the API:** the admin app's files would stay reachable.
- **A firewall that allows only Cloudflare's addresses:** other Cloudflare accounts send from the same addresses.
- **`cloudflared` as a service of the host:** the admin site would need a port that every program on the server can reach, and updates would be by hand.
- **The token in a file:** one more step on the server, and a deploy could not change it.

## Consequences

- The operator adds the Access application, the tunnel with its public host name, and three environment values ([deploy runbook](../runbooks/deploy-production.md#enable-the-admin-app)).
- The token can be read in the server's `.env` and with `docker inspect` by members of the `docker` group, who already control the server.
- The `cloudflared` version is raised by hand. Cloudflare supports releases up to a year older than the newest.
- A healthy `cloudflared` shows that the tunnel is connected, not that Protect with Access is on.
- The repository's checks cannot reach Cloudflare. The tunnel, the token check, and the client address that arrives through it are checked on the server.
- Switching the admin app off removes two containers.
- With the profile on, a deploy waits for the tunnel to connect, so a failing tunnel fails the deploy job after the main app was updated.
