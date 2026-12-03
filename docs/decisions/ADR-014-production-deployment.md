# ADR-014: Production deployment behind Cloudflare and a shared host nginx

- Status: Accepted
- Date: 2026-11-28
- Supersedes: ADR-001 (its reverse proxy and TLS choice only; the rest of ADR-001 stands)

[ADR-060](ADR-060-deploy-with-ghcr.md) supersedes points 5 and 6, and the one env file per service of point 7.

## Context

[ADR-001](ADR-001-tech-stack.md) chose Caddy for TLS, the static web files, and forwarding `/api`. The VPS is shared: other services run behind an nginx installed on the host, which serves ports 80 and 443. The user deploys by their own guide, "Deploy with GitHub Container Registry (GHCR)", which uses that nginx behind a Cloudflare proxy. [ADR-009](ADR-009-transactional-email-brevo.md) requires the production proxies to replace `X-Forwarded-For` with the real client address, and [ADR-013](ADR-013-workspace-isolation-rls.md) holds the first deployment until row-level security is in place. [architecture.md](../specs/architecture.md) listed a privacy policy and terms as needed before opening public sign-up.

The requirements are in [Phase 2: First deployment](../specs/phase-2-first-deployment.md).

## Decision

1. **Request path:** browser → Cloudflare proxy (TLS, SSL mode Full (strict)) → host nginx, with a Cloudflare Origin Certificate → the `web` container, published only on the loopback address → the `api` container.
2. **Host nginx** is shared and stays outside Compose. FinTrack has one site on it, and its settings are limited to that site. A template is kept in the repository; the pipeline never edits the host.
3. **Client address:** that site takes the address from `CF-Connecting-IP`, only for requests that come from Cloudflare's ranges, and overwrites `X-Forwarded-For` with it. `web` passes the header on without appending to it.
4. **`web` container:** nginx that serves the static files with the single-page-app fallback, adds the security headers, and forwards `/api`.
5. **Images:** three private images in GHCR: `api` (which also runs the worker and the migrator, keeping ADR-001's single backend image), `web`, and `backup`.
6. **Delivery:** GitHub Actions over SSH. Once a deploy switch is on, a push to `main` that passes the checks deploys by itself; the user's push is the approval. Before that, nothing deploys. Every deploy, by push or by hand, first verifies that the release is a commit of `main` that passed its checks and is not older than the first release with row-level security, and then deploys that commit's recorded image digests. It prepares the release beside the running one, takes a backup, then migrates; the backup job follows a new release only after it is verified. However a deploy fails, the application then runs the last verified release, checked on the VPS, or is stopped, and the scheduled backup keeps using that release. Rollback redeploys an earlier release. Migrations only move forward. No release that can run may be left on a schema it cannot work with; this ADR does not decide how. The spec of the change that builds the pipeline designs it, and deploys stay off until that spec is reviewed and built.
7. **Secrets:** the deploy secrets are secrets of one GitHub environment that only `main` may deploy to, and only the user has write access to the repository. For a private repository this needs GitHub Pro or higher (GitHub's documentation, read on 2026-11-28). On the VPS the secrets become one env file per service, each with only what that service needs. No image holds a secret.
8. **TLS ends at Cloudflare,** accepted knowing that Cloudflare can read passwords, financial data, and, later, AI API keys as they are entered.
9. **Public sign-up** is open from the first deployment, before there is a privacy policy or terms. Phase 4 adds them.
10. **Domain and VPS provider:** not chosen yet. They are recorded here when chosen.

### Rejected

- **The API serves the static files:** it gives up ADR-001's separation of frontend and backend.
- **Host nginx serves the static files:** a deploy would have to write files on a shared host, and routing would live outside the repository.
- **Two loopback ports, with host nginx routing `/api`:** more hand-edited host settings, and routing outside version control.
- **Cloudflare DNS only, with certbot on the host:** TLS would end on the VPS, but the user chose the guide's proxied setup.
- **One env file for all services:** the API would hold the password of the role that owns the tables.
- **Repository-level secrets:** a workflow on any branch can read them, so neither the branch checks nor the deploy switch would protect the deploy key.
- **Docker secrets read from files:** the API reads only environment variables today. This stays open for the AI master key.
- **A scheduler inside a container for backups:** it adds a dependency; a host timer that runs a one-off service is simpler.
- **Closing sign-up with an environment variable once the first account exists:** closing it takes another deploy, and if that deploy fails, the release with sign-up open stays or comes back. Keeping it closed would need a further safeguard. The user chose to leave sign-up open.

## Consequences

- Anyone can sign up, and the user accepts what follows: strangers can make FinTrack send verification email through the user's Brevo account, held back only by the rate limit; their financial data is kept on the VPS and passes through Cloudflare with no privacy policy or terms; and response times may reveal that an email has an account (not checked).
- Because strangers can be users from the first day, row-level security before the first deployment ([ADR-013](ADR-013-workspace-isolation-rls.md)) and the correct client address (point 3) carry more weight.
- The origin certificate does not renew itself, and the list of Cloudflare ranges has to be kept up to date. A stale list makes callers behind a new range share one rate-limit bucket.
- The deploy user is in the `docker` group, which gives root access to the shared VPS. Anyone who can push to `main`, including a tool or token that acts as the user, can use that access.
- While the repository is private, deploying depends on a paid GitHub plan.
- How migrations stay safe is still open. The known hazards are listed in requirement 4.7 of the spec.
- The backup provider must be able to keep a restorable copy even against the credentials stored on the VPS, which narrows the choice.
- Any local process can reach the loopback port and set `X-Forwarded-For`, so the other services on the host are trusted.
- Besides 80 and 443, which [architecture.md](../specs/architecture.md) names, SSH stays open for deploys.
- The deploy job can leave the newest commit undeployed, because only one run waits at a time.
- Old image versions pile up in GHCR until they are removed by hand.
- The header rule of ADR-009 now applies to two hops: the host nginx and `web`.
- The proxy requirements that were in the earlier phase 2 spec are replaced by [Phase 2: First deployment](../specs/phase-2-first-deployment.md).
