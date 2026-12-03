# ADR-060: The first deployment follows the user's GHCR guide

- Status: Accepted
- Date: 2026-12-03
- Supersedes: points 5 and 6 of [ADR-014](ADR-014-production-deployment.md), and its one env file per service (point 7); for the first deployment, the row-level security deadline of [ADR-013](ADR-013-workspace-isolation-rls.md), the order of [ADR-015](ADR-015-feature-first-delivery-order.md), and the tested restore of [architecture.md](../specs/architecture.md#acceptance-criteria) AC-3

## Context

The draft [deployment spec](../specs/phase-2-first-deployment.md) had grown large, kept open review findings, and waited for row-level security. On 2026-12-03 the user asked for a deploy workflow by their own guide, "Deploy with GitHub Container Registry (GHCR)", and its companion guide for nginx with a Cloudflare origin certificate, with PostgreSQL in Docker. They were told that the spec is a draft, that ADR-015 puts deployment last, that ADR-013 requires row-level security first and none exists, and that sign-up is public. They chose the guide, no database backup, and no checks before a deploy.

## Decision

1. **The guide is followed, not the deployment spec.** The spec stays a draft and describes work that is not built.
2. **Images:** two private GHCR images: `api`, which also runs the worker and the migrator, and `web`. There is no `backup` image.
3. **Delivery:** a push to `main` builds and publishes, and deploys over SSH while the repository variable `DEPLOY_ENABLED` is `true`; otherwise the `deploy` job is skipped. The user asked for this switch on 2026-12-03, to keep the deploy off until the server is configured. A manual run with `sha-<7 hex>` redeploys an earlier image. No test or lint job, no release verification, and no digest pinning. Actions are pinned to major version tags, not to commits.
4. **Server:** one Compose project, `fintrack`, with `postgres`, `api`, `worker`, `web`, and the one-off `migrate`. One `.env`, written from the `ENV_FILE` secret; Compose hands each service only the variables it reads.
5. **Database:** PostgreSQL in Docker with a named volume and no published port. The API, the worker, and the migrator all connect as the superuser that the image creates.
6. **No backup and no tested restore.**
7. **No row-level security before this deployment.** The work of ADR-013 stays open.
8. **Kept from ADR-014:** the request path (point 1), the host nginx outside Compose with a template in the repository (point 2), the client address from `CF-Connecting-IP` with `X-Forwarded-For` overwritten once and passed on unchanged (point 3), TLS ending at Cloudflare (point 8), and public sign-up (point 9). Secrets stay in the `production` environment on GitHub (point 7).
9. **Headers:** `web` sends `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, and `X-Frame-Options`. It sends no Content-Security-Policy, which ADR-014 point 4 covers with "the security headers" and the spec writes out; adding it needs a browser check of every screen.
10. **Beyond the guide:** the worker writes a file when pg-boss has started, so that its healthcheck can hold back a deploy; container logs rotate; only `main` may run the `deploy` job; each job asks for its own token permissions, so that the token sent to the server can pull images but not push them; and [`infra/smoke-test.sh`](../../infra/smoke-test.sh) runs the images and the production Compose file on a development machine.

### Rejected

- **The application database role without row-level security:** it belongs to the row-level security work.
- **A scheduled `pg_dump` on the VPS, or one sent off the VPS:** both were offered, and the user chose no backup.
- **A check job before the build:** offered, and the user chose none.

## Consequences

- **One query without its `workspace_id` filter can show or change another user's financial data,** and anyone can sign up. Only the application code prevents it.
- **Losing the volume, the disk, or the VPS loses all data,** and a migration or a mistake that damages data cannot be undone.
- A push to `main` that breaks a test can reach production. A release that does not start fails the deploy job, but nothing brings the previous one back.
- A migration runs while the previous release is still serving, and no backup is taken before it.
- A rollback uses the newest Compose file and the newest schema.
- A flaw in the API or the worker gives superuser access to the database.
- The deploy user is in the `docker` group, which gives root access to the shared VPS. Anyone who can push to `main` can use it.
- A moved action tag would run new code in a job that can push images or reach the deploy secrets.
- The workflow has not run on GitHub yet. Setup and checks are in the [runbook](../runbooks/deploy-production.md).
