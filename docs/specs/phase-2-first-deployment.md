# Phase 2: First deployment

Status: draft

The first deployment does not follow this spec: [ADR-060](../decisions/ADR-060-deploy-with-ghcr.md) records what is built instead, and the [runbook](../runbooks/deploy-production.md) how to use it.

## Goal

Deploy FinTrack to a VPS that other services share, with encrypted backups every 6 hours, stored off the VPS, so Bao can use it for real on a phone. Sign-up is open to anyone from the first deployment ([ADR-014](../decisions/ADR-014-production-deployment.md)). It is built last, after the features ([ADR-015](../decisions/ADR-015-feature-first-delivery-order.md)); the title and file name keep "Phase 2" from the earlier order.

References:

- Architecture: [architecture.md](architecture.md).
- Decisions: [ADR-001](../decisions/ADR-001-tech-stack.md), [ADR-009](../decisions/ADR-009-transactional-email-brevo.md), [ADR-011](../decisions/ADR-011-e2e-email-capture.md), [ADR-013](../decisions/ADR-013-workspace-isolation-rls.md), [ADR-014](../decisions/ADR-014-production-deployment.md).
- Start condition: phases 2 and 3 are `implemented`, and requirements 1–3 of [phase 4](phase-4-public-launch.md) pass the checks that need no server. Before work starts, this spec and ADR-014 are reviewed again.
- The first production deploy also needs the spec that implements row-level security (ADR-013, rule 3) to be `implemented`. That work is not designed here.

## Open review findings

This draft has not passed independent review. Resolve these four findings before approving it:

- **O-1, the deployment gate cannot pass (high):** G2 requires every criterion with automated evidence to pass before `DEPLOY_ENABLED` is turned on, but AC-2 and AC-9 get that evidence from the `deploy` job, which is skipped until then. G2 has to name the checks that must pass beforehand, and leave AC-2 and AC-9 to the first deploy.
- **O-2, a release older than the first one can stay deployable (high):** until a first deploy has passed, 6.4 accepts any descendant of `MIN_RELEASE_SHA`, so a push made during the launch can be deployed before the chosen commit, which then still passes. A retried job can also keep an old `plan` result after the variable has moved, because 6.6 repeats only the stale-run check. Until the first release is verified, only the chosen commit should pass, and every attempt should check the current floor again before it uses SSH.
- **O-3, sign-up opens before any tested restore (high):** the first deploy step puts public sign-up online, and the test restore comes at step 4. [architecture.md](architecture.md#acceptance-criteria) AC-3 requires a successfully tested restore before FinTrack is opened to others, and [ADR-014](../decisions/ADR-014-production-deployment.md) does not change that. Either the first verification stays closed to the public until a restore has passed, or a decision to deviate is recorded.
- **O-4, the backup alert leaves less time than 7.10 says (medium):** the 13 hours count from the ping sent after the upload, but a backup holds the data as of its start. After a slow upload, the 11 hours left can exceed the 24-hour limit. The alert and the deadline should follow the age of the newest stored snapshot, and the backup drill should include a slow upload.

## Requirements

### 1. Edge and network

- **1.1 Request path:** browser → Cloudflare proxy (TLS; SSL mode Full (strict)) → host nginx (Cloudflare Origin Certificate) → `web`, published on the loopback address at `WEB_PORT` → `api` on the Compose network.
- **1.2 Host nginx:** it runs outside Compose and serves other sites too. FinTrack adds one site, for its own hostname only, installed by hand from the template `infra/nginx/fintrack-host.conf.example` (placeholders only). The pipeline never edits it. Port 80 answers 301 to HTTPS. `client_max_body_size 1m`. Every request goes to `WEB_PORT`.
- **1.3 Client address:**
  - In the FinTrack site only, nginx takes the real address from Cloudflare: `set_real_ip_from` for every current Cloudflare IPv4 and IPv6 range, and `real_ip_header CF-Connecting-IP`.
  - It then **overwrites** the header with `proxy_set_header X-Forwarded-For $remote_addr`. It never uses `$proxy_add_x_forwarded_for`, which keeps values the caller sent. It also sets `Host` and `X-Forwarded-Proto https`.
  - `web` passes `X-Forwarded-For` to `api` unchanged and never appends to it.
  - The API receives exactly one address, the client's ([ADR-009](../decisions/ADR-009-transactional-email-brevo.md)).
  - Other sites on the host behave as before.
- **1.4 Ports:** only `web` publishes a port, and only on the loopback address, because ports that Docker publishes bypass UFW. FinTrack relies on no inbound port other than 80, 443, and SSH, and opens none of its own in UFW or a provider firewall.
- **1.5 Origin certificate:** the files are owned by root and the key has mode 0600. The deploy runbook records the expiry date. Renewal is manual; certbot is not used.
- **1.6 Caching:** Cloudflare does not cache `/api`. Check its default and add a rule if needed.

### 2. Containers and images

- **2.1 Compose:** `infra/docker-compose.yml` with the fixed project name `fintrack`. Long-running services: `web`, `api`, `worker`, `postgres`. One-off services under `profiles: [tools]`: `migrate`, `backup`.
- **2.2 Images:** three private GHCR images, each tagged `sha-<7 hex>` and `latest` from the same commit:
  - `api` (`apps/api/Dockerfile`), which runs `api`, `worker`, and `migrate` with different commands ([ADR-001](../decisions/ADR-001-tech-stack.md));
  - `web` (`apps/web/Dockerfile`);
  - `backup` (`infra/backup/Dockerfile`), with a PostgreSQL 18 client, `age`, and an S3 client.
- **2.3 Hardening:** containers run as non-root users where the image allows it, and base images are pinned. `postgres` uses `postgres:18.7-alpine`, as in development.
- **2.4 Nothing secret in an image:** `.dockerignore` excludes `**/.env` and `**/.env.*` and keeps `.env.example`. No secret goes into `ARG`, `ENV`, or a build argument. The web build uses no `VITE_` variable today; any added later is public.
- **2.5 Contents:** the `api` image holds no `apps/e2e` or test code ([ADR-011](../decisions/ADR-011-e2e-email-capture.md)).
- **2.6 Healthchecks:** `postgres` uses `pg_isready`, `api` uses `/api/health`, `web` uses `/`, and `worker` follows 5.3.
- **2.7 Restart:** every long-running service has `restart: unless-stopped`.
- **2.8 Logs:** every service uses the `json-file` driver with `max-size: 10m` and `max-file: 3`, set in Compose. The Docker daemon settings, which other services share, are not changed.

### 3. Configuration and secrets

- **3.1 One env file per service, with only what it needs:**

  | Service | Variables |
  | --- | --- |
  | `api` | `DATABASE_URL` (application role), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `BREVO_API_KEY`, `EMAIL_FROM`, `NODE_ENV=production`, `HOST`, `PORT` |
  | `worker` | `DATABASE_URL` (its own role's), `NODE_ENV` |
  | `migrate` | `DATABASE_URL` (owner role) |
  | `postgres` | `POSTGRES_PASSWORD` (the superuser's), `POSTGRES_USER`, `POSTGRES_DB` |
  | `backup` | the dump credentials, the `age` recipient, the storage credentials, the monitor's ping URL |

  `web` needs no secret. The Compose project's `.env` holds only `IMAGE_TAG`, the digests of the three images, and `WEB_PORT`.
- **3.2 Delivery:** the deploy job writes each service's file from its own environment secret (`ENV_API`, `ENV_WORKER`, `ENV_MIGRATE`, `ENV_POSTGRES`, `ENV_BACKUP`) into this deploy's directory (6.6), with mode 0600, by writing a new file and renaming it into place. It writes `.env` the same way, with `WEB_PORT` from a GitHub variable. Secret values are never printed.
- **3.3 Where application secrets live:** only in the secrets of the `production` environment on GitHub (6.12) and in the env files on the VPS. Committed example files list names without values.
- **3.4 Origins:** `TRUSTED_ORIGINS` is not set in production, and `BETTER_AUTH_URL` is the public HTTPS origin.
- **3.5 Listen address:** `api` sets `HOST` so that it listens on all interfaces inside its container. The default in `src/main.ts` is loopback only.

### 4. Database and migrations

- **4.1 Storage and access:** the data is in a named volume. `postgres` publishes no port and is reachable only on the Compose network.
- **4.2 Roles:**
  - The superuser is used to initialize the cluster, and by `backup` if it needs it.
  - Migrations run as the owner of the tables.
  - `api` and `worker` use the roles that the row-level security spec defines.
  - `web`, `api`, and `worker` hold neither the owner's nor the superuser's password.
  - Roles are created by a documented step that can run again safely and that has run before the first migration. The row-level security spec decides where that step lives, and adds it to the deploy or first-deploy steps.
- **4.3 Production migrations** run through `docker compose run --rm -T migrate` before the new containers start.
- **4.4 Lock:** `runMigrations` takes a PostgreSQL session advisory lock around `migrate` and releases it afterwards.
- **4.5 Schema:** the migrator sets `search_path` to `public` explicitly, and runtime roles cannot create objects in `public`.
- **4.6 Database name:** `api` and `worker` check `current_database()` at startup, as the migrator does, and exit on a mismatch.
- **4.7 Migration safety:** no release that runs, or can be deployed, restored, or rolled back to, may be left on a schema it cannot work with. Migrations are never reverted. This spec does not design how that is guaranteed: the spec of the change that builds the pipeline does, and gets independent review (G11). Its design has to answer at least these known hazards, none of which the `select 1` of 5.2 detects:
  - **Skipped releases:** one push with several commits builds only the last one, and a stale run, a failed deploy, or a switched-off `deploy` job skips releases. So the running release can be several commits behind the one before the release being deployed.
  - **A dependency that comes back:** a later commit can again use something that an earlier one stopped using, so the order of commits does not show that two releases are compatible.
  - **Migrations skipped without an error:** the migrator of the installed Drizzle (0.45.4) applies only migrations stamped later than the last one applied. On the live database it skips a rewritten migration that was already applied, and a new one with an older stamp, for example from a merged branch. `check` still passes, because it builds a new database. The same holds after a failed first deploy that keeps its database.

### 5. Application changes

- **5.1 Body size:** 1 MB at both nginx hops, and an explicit application limit (recommended: 100 kB) for JSON routes and for `/api/auth/*`. A larger body gets 413.
- **5.2 Health:** `/api/health` returns 200 `{"status":"ok"}` only when `select 1` succeeds within 2 seconds, and otherwise 503 with no details. This changes today's behavior, so the tests that call it without a database change too.
- **5.3 Worker health:** the worker's healthcheck fails if pg-boss has not started or has stopped, for example through a heartbeat file.
- **5.4 Security headers:** `web` adds these to every response, including `/api`, with nginx's `always`. The CSP is checked against every screen:
  - `Strict-Transport-Security: max-age=31536000`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-Frame-Options: DENY`
  - `Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-enHx7kIw85EB2rp1xJyEIYOcOLAZQghmAGhUpqB2GDY='; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`
  - The hash allows the one inline script of `apps/web/index.html`, which sets the theme before the first paint ([ADR-059](../decisions/ADR-059-redesign-theme-choice.md)). It covers the text of that script exactly, so every change of the script, spaces included, needs a new hash.
- **5.5 Static files:** an unknown path outside `/api` returns `index.html` with 200. Hashed assets are cached long and marked immutable; `index.html` is `no-cache`. Only `/api/*` is proxied.
- **5.6 Session cookie:** in production it is `HttpOnly`, `Secure`, and `SameSite=Lax`.
- **5.7 Outdated comment:** update the comment in `apps/web/vite.config.ts` that names the earlier proxy choice ([ADR-014](../decisions/ADR-014-production-deployment.md)).
- **5.8 Email sender:** `EMAIL_FROM` uses a domain that Brevo has verified.

### 6. CI and deploy pipeline

- **6.1 Workflow:** `.github/workflows/deploy.yml` runs on a push to `main`, on a pull request (checks only, with no deploy secrets), and by hand (`workflow_dispatch`) with an `image_tag`. A run by hand on a branch other than `main` deploys nothing.
- **6.2 `check` job:** `pnpm install --frozen-lockfile`, then `format:check`, `lint`, `typecheck`, `test`, `build`, `test:integration` against a PostgreSQL 18.7 service, and `test:e2e`.
- **6.3 `build-and-push` job:** it runs for a push to `main` and needs `check`. Only this job gets `packages: write`. The others get `contents: read`, plus `packages: read` where they pull; `plan` also gets `actions: read`, and whatever read access the place of the digests needs. Third-party actions are pinned to a commit SHA. For each commit it records the digests of the three images, in a place that only this job writes and that lasts as long as the release may be deployed. No image is pushed by hand.
- **6.4 `plan` job:** it accepts only a tag matching `^sha-[0-9a-f]{7}$`, so `latest` is rejected. For a push, it marks the run stale if `main` has moved on. Then, for a push and for a run by hand alike, it verifies the release, and fails unless all of these hold:
  - the tag names one commit, and that commit is on `main`;
  - the `check` job of a `push` run of this workflow on `main` passed for that exact commit. `plan` reads this through GitHub's REST API for workflow runs and their jobs, matching the workflow file, the `push` event, the branch `main`, and the full commit SHA;
  - the commit is the one in the repository variable `MIN_RELEASE_SHA`, or a descendant of it. That variable names the commit of the first deploy, which meets G1, so neither a release without row-level security nor one older than the first deployed passes. Until a first deploy has passed, the variable moves to the commit being tried;
  - the recorded digests of the three images can be read.

  This job has no deploy secrets, and `deploy` does not start unless it succeeds.
- **6.5 Deploy switch:** the `deploy` job is skipped unless the repository variable `DEPLOY_ENABLED` is `true`. This covers pushes and runs by hand. The user sets it only after every item of the deployment gate holds.
- **6.6 `deploy` job:**
  - Once the switch is on, a push to `main` that passes `check` deploys with no further approval: the user's push is the approval.
  - It uses the `production` environment with no required reviewers, runs only for `main` (the workflow checks this itself), uses the concurrency group `deploy-production` with `cancel-in-progress: false`, and checks again for a stale run.
  - SSH uses `SSH_KNOWN_HOSTS` with `StrictHostKeyChecking yes`.
  - It takes the Compose file from the release's own commit, and every image by the digest recorded for that commit (6.3), never by tag alone.
  - **Releases on the server:** every deploy, including one of a release deployed before, gets a new directory under `DEPLOY_PATH`, holding its Compose file, env files, and `.env`. A `current` link points to the directory of the last deploy that passed verification (6.7). A deploy prepares and runs its own directory and never edits the one that `current` points to.
  - Steps, in order:
    1. create this deploy's directory: upload the Compose file and write the env files;
    2. log in to GHCR with the job's `GITHUB_TOKEN` (fallback: a classic `read:packages` token);
    3. pull every image of the new release, including those of the `tools` services;
    4. start `postgres` and wait until it is healthy;
    5. take the pre-migration backup (7.2) with the new release; if it fails, stop here;
    6. run `migrate`;
    7. `docker compose up -d --remove-orphans --wait --wait-timeout 120`;
    8. run the verification of 6.7;
    9. only if it passes, move `current` to the new release in one rename;
    10. log out, whether or not the deploy succeeded, after anything the failure rules below require. After a successful one, clean up old FinTrack images and deploy directories, keeping what `current` and the successful deploy before it use.
  - Every `docker` command inside the SSH script reads from `/dev/null`.
  - **Failure rules:** however a deploy fails or is cancelled, once the pipeline has finished, all three hold:
    1. `web`, `api`, and `worker` either all run the digests of the release that `current` points to and are all healthy, as checked on the VPS itself, or are all stopped. Bringing that release back is tried first; migrations are not reverted, so 4.7 has to keep it able to run. If the first state cannot be shown, the three are stopped. On a first deploy there is no `current`, so they are stopped. `postgres` keeps running. When the checks on the VPS pass for the `current` release and only the check from outside (6.7) fails, it keeps running, because the cause may be outside FinTrack.
    2. `current` points to the last deploy that passed verification, and its directory and images are kept, so the scheduled backup uses the configuration and images that last worked.
    3. The job ends as failed and says which state rule 1 reached.

    If the runner or the connection to the VPS is lost, the pipeline cannot enforce these rules; the runbook gives the steps to bring the VPS to rules 1 and 2 by hand. The spec of the change that builds the pipeline turns the rules into failure drills, at least for a failure before any container changes, one after only some containers were replaced, one in which bringing the release back also fails, and a first deploy. That spec and its drills get independent review.
- **6.7 Verification:** a check separate from the deploy script confirms that every long-running service is healthy and that `web`, `api`, and `worker` run the digests of the release being deployed. From the runner, the public origin answers `/api/health` with 200 over HTTPS, and HTTP answers 301.
- **6.8 Rollback:** a run by hand with an earlier tag. It skips `check` and the build but not the verification of the release (6.4). Migrations are not reverted, so a rollback must also satisfy 4.7.
- **6.9 Known limitation:** the concurrency group keeps one pending run, so the newest commit can stay undeployed. A run by hand with its tag fixes this.
- **6.10 Cleanup in GHCR:** nothing removes old versions automatically. The runbook covers doing it by hand.
- **6.11 Deploy user:** a dedicated user in the `docker` group, with an SSH key used only for this. Membership of that group gives root access to the shared VPS; this is accepted.
- **6.12 Who can reach the deploy secrets:** the checks that the workflow makes on itself (the branch in 6.1 and 6.6, the switch, and 6.4) do not protect a secret, because someone who can push a branch can change the workflow on it. So all of these must hold:
  - the repository is on a GitHub plan that gives a private repository environments, environment secrets, a branch limit on an environment, and branch protection. GitHub's documentation, read on 2026-11-28, says GitHub Free does not and GitHub Pro does;
  - every deploy secret (the `SSH_*` values, `DEPLOY_PATH`, and each `ENV_*`) is a secret of the `production` environment, with no copy at repository or organization level;
  - that environment exists and is configured before any secret is added. Its deployment branches are the selected branch `main` and nothing else: no tag or wildcard pattern, and not the "protected branches only" option, which lets every branch deploy when no protection rule exists;
  - `main` is protected against force pushes and deletion;
  - only the user has write access to the repository. Whoever can push to `main`, including any tool or token that acts as the user, can deploy and so use the deploy key;
  - only `deploy` uses the `production` environment, and no job runs on a self-hosted runner.

  If any of these cannot be met, `DEPLOY_ENABLED` stays off and no deploy secret is stored in GitHub.

### 7. Backup and restore

- **7.1 Schedule:** a systemd timer on the host runs `docker compose --profile tools run --rm -T --no-deps backup`, from the directory that `current` points to, every 6 hours: at 03:00, 09:00, 15:00, and 21:00 Asia/Ho_Chi_Minh. With `--no-deps`, the backup never recreates `postgres`.
- **7.2 Pre-migration backup:** each deploy takes one before `migrate`, stored under the `predeploy/` prefix and kept 7 days. It never pings the monitor, so it cannot hide a failing scheduled backup.
- **7.3 Contents:** `pg_dump -Fc` of the database, plus `pg_dumpall --roles-only --no-role-passwords`, taken by a role that sees every row despite row-level security (a superuser, or a role with `BYPASSRLS`).
- **7.4 Encryption:** with `age`, to a public recipient. The user keeps the private key off the VPS (a password manager and one offline copy), so the VPS cannot decrypt the backups. The dump is streamed into encryption and upload; no plaintext dump is written to disk.
- **7.5 Storage:** S3-compatible storage outside the VPS. The credentials on the VPS are limited to the backup bucket, and every backup gets a new object name. They must be **unable to destroy a backup that is still within its retention**: whatever they delete or overwrite, a copy that can be restored remains, and they cannot change lifecycle rules, retention, versioning, or locks. Those are managed with another account whose credentials are never on the VPS. The user chooses a provider that can enforce this; a provider that cannot is not used.
- **7.6 Retention:** 7 daily, 4 weekly, and 6 monthly copies, plus recent ones from within the day. The 03:00 run writes to `daily/`, also to `weekly/` on Sundays and `monthly/` on the first of the month. The other runs write to `intraday/`. Lifecycle rules at the provider expire `daily/`, `weekly/`, and `monthly/` after 7, 28, and 186 days, `intraday/` after 2 days, and `predeploy/` after 7 days, including any older versions that the protection of 7.5 keeps.
- **7.7 Failure signal:** only a successful scheduled backup pings a monitor outside the VPS, which alerts after 13 hours without a ping. A failed step exits with a non-zero status.
- **7.8 Restore:** the runbook covers decrypting on a trusted machine, creating the roles again and setting their passwords, `pg_restore` into an empty database, confirming that no migration is pending, comparing row counts per table, and starting the release against the result.
- **7.9 Restore tests:** one before real use, then one a month, each logged in the runbook.
- **7.10 Accepted loss:** at most 24 hours of data. While every run succeeds, the newest copy is about 6 hours old at most, and about 12 after one failed run. The alert at 13 hours leaves 11 hours to fix the backup, so the limit holds when the user acts on the alert within that time.

### 8. Runbooks and docs

- **8.1** `docs/runbooks/deploy-production.md`: one-time host setup (deploy user, nginx site, certificate and its expiry, firewall, Cloudflare settings, timer), the GitHub plan, environment, branch protection, and access settings of 6.12, the secrets and variables, the deploy switch, `MIN_RELEASE_SHA`, deploy, rollback, applying the failure rules of 6.6 by hand, GHCR cleanup, and Verify.
- **8.2** `docs/runbooks/restore-backup.md`, with a log of restore tests.
- **8.3** Record the domain and VPS in [ADR-014](../decisions/ADR-014-production-deployment.md) once chosen, and close that open decision in [architecture.md](architecture.md#open-decisions).

## Deployment gate

Every item must hold before `DEPLOY_ENABLED` is set to `true`:

- [ ] **G1:** the row-level security spec is `implemented`, the ADR-013 isolation tests pass in the `check` job of the commit to be deployed, and `MIN_RELEASE_SHA` names that commit (6.4).
- [ ] **G2:** every acceptance criterion with automated evidence passes in CI.
- [ ] **G3:** the domain and VPS are chosen and recorded.
- [ ] **G4:** Cloudflare has proxied DNS and Full (strict); the origin certificate is installed and its expiry recorded.
- [ ] **G5:** the nginx site is installed, `nginx -t` passes, and the other sites still answer.
- [ ] **G6:** no firewall opens a port for FinTrack beyond 80, 443, and SSH.
- [ ] **G7:** every condition of 6.12 holds, the secrets and variables are set, and the known hosts were checked by hand.
- [ ] **G8:** Brevo has verified the sender domain.
- [ ] **G9:** the backup is ready: bucket, lifecycle rules, `age` key pair with the private key off the VPS, monitor, and timer. With the VPS's own credentials, an attempt to delete and to overwrite a test object left a copy that could be restored, and an attempt to change the protection of 7.5 failed.
- [ ] **G10:** both runbooks are written.
- [ ] **G11:** the change that builds the pipeline has its own spec, approved and independently reviewed, that designs how 4.7 is met and the failure drills of 6.6; it is built, and its automated checks pass.

First deploy, in this order:

1. Set `DEPLOY_ENABLED` to `true`, and run the workflow by hand with the tag of a commit that meets G1.
2. Check from outside the VPS that the app port, the API port, and the PostgreSQL port do not answer (AC-3).
3. Sign up and verify your own account.
4. Run a backup and test-restore it.

## Acceptance criteria

- **AC-1:** A push whose `check` job fails builds and deploys nothing. Evidence: CI run history.
- **AC-2:** With the switch on, a passing push to `main` leaves every long-running service healthy, with `web`, `api`, and `worker` running that commit's images; over HTTPS `/api/health` answers 200, and HTTP answers 301. The failure drills of 6.6 show its three rules: a deploy forced to fail after the containers were replaced ends as failed with the previous release running and healthy; one in which bringing that release back also fails, and a failed first deploy, end with `web`, `api`, and `worker` stopped. Evidence: the CI verification step; the drills are user-confirmed.
- **AC-3:** From outside the VPS, `WEB_PORT`, port 3000, and port 5432 do not answer. On the VPS, `curl --resolve` pointing the hostname at the loopback address reaches FinTrack through nginx. Evidence: user-confirmed, logged in the runbook.
- **AC-4:** A sign-in sent through the public path with a forged `X-Forwarded-For` is counted in `rate_limits` under the caller's real address, and another site on the host receives the same headers as before. Evidence: user-confirmed.
- **AC-5:** Besides what its image sets, each container has only the variables of 3.1; `web`, `api`, and `worker` hold neither the owner's nor the superuser's password. Evidence: inspection, with a runbook command that prints names only.
- **AC-6:** Two migration runs at the same time both succeed and apply each migration once; the migrator's `search_path` is `public`; `api` and `worker` exit when connected to a database with another name. Evidence: automated, `pnpm test:integration`.
- **AC-7:** A body above the application limit gets 413 on `/api/auth/sign-up/email` and on a JSON route, without reaching the handler. Evidence: automated, `pnpm test:integration`.
- **AC-8:** `/api/health` answers 503 when the database cannot be reached and 200 when it can. Evidence: automated, `pnpm test:integration`.
- **AC-9:** After a deploy, `docker compose ps` shows every long-running service healthy, and the worker turns unhealthy when pg-boss stops. Evidence: the CI verification step; the worker case is user-confirmed.
- **AC-10:** On the public origin, opening `/transactions` directly returns the app with 200, the headers of 5.4 are present, and every screen loads with no CSP violation. Evidence: browser.
- **AC-11:** The production session cookie is `HttpOnly`, `Secure`, and `SameSite=Lax`; the verification email comes from the verified domain, and its link opens the public origin. Evidence: user-confirmed.
- **AC-12:** No image layer or image history holds an `.env` file or a secret, and the `api` image holds no `apps/e2e`. Evidence: inspection, with `docker history --no-trunc` and a file search described in the runbook.
- **AC-13:** After a full day, there is an encrypted object under every prefix due that day, including `intraday/`, unreadable without the private key, and no plaintext dump on disk; pausing the timer for over 13 hours raises the alert. Each deploy leaves a `predeploy/` object without pinging the monitor, and a deploy whose backup fails runs no migration. After a deploy that fails at the pull, and after one that fails at the pre-migration backup, the next scheduled backup still succeeds. With the VPS's credentials, deleting and overwriting a test object leaves a copy that can be restored, and changing the protection of 7.5 fails. Evidence: user-confirmed.
- **AC-14:** A restore into a temporary PostgreSQL, following the runbook, succeeds: roles created again, no migration pending, and equal row counts; it is logged. Evidence: user-confirmed.
- **AC-15:** A run by hand with the previous tag deploys without a build, by the recorded digests. `latest`, a malformed tag, and a well-formed tag that fails any condition of 6.4 (for example, a commit older than `MIN_RELEASE_SHA`, or one whose `check` failed) fail in `plan`, before any SSH connection. Evidence: CI run history.
- **AC-16:** The `check` job of the first deployed commit shows the ADR-013 isolation tests passing. Evidence: CI run history.
- **AC-17:** `docker inspect` shows the log options of 2.8. Evidence: user-confirmed.
- **AC-18:** While `DEPLOY_ENABLED` is not `true`, a passing push builds the images and the `deploy` job is skipped, and so is a run by hand. A workflow pushed on another branch that names the `production` environment is refused by GitHub and reads no deploy secret, and no deploy secret exists at repository or organization level. Evidence: CI run history; the settings and the other-branch trial are user-confirmed.

## Out of scope

- The design of row-level security, which has its own spec.
- Delivery of the AI master key, which belongs to the AI spec; secret delivery will then need extending.
- Uptime Kuma, error tracking, and pino logging.
- Automatic certificate renewal and automatic GHCR cleanup.
- Zero-downtime deploys and automatic migration rollback.
- Staging and high availability.
- Protection for public sign-up beyond email verification and the existing rate limit: hiding through response times whether an email has an account, CAPTCHA, an allowlist, and the privacy policy and terms (phase 4).
- Cloudflare WAF, Authenticated Origin Pulls, and limiting the origin to Cloudflare addresses.

## Done by the user

- Choose the domain, a VPS with at least 2 vCPU and 4 GB of RAM free, a backup storage provider that meets 7.5, the backup monitor, and a free loopback `WEB_PORT`.
- Have a GitHub plan that meets 6.12, and make its environment, branch protection, and access settings.
- Set up Cloudflare (DNS, origin certificate, Full (strict)), the nginx site and firewalls, the deploy user with its SSH key and checked known hosts, the GitHub secrets and variables, the Brevo sender domain, the `age` key pair (keeping the private key), and the systemd timer.
- Follow the first-deploy steps, run the monthly restore tests, and approve this spec.

## Open items to check during implementation

None of these has been checked:

- The current Cloudflare ranges and how to keep them up to date, and whether nginx accepts the real-address directives inside one site only.
- Cloudflare's default caching for `/api`, and how long an origin certificate lasts.
- Which GitHub plan the repository is on, and whether the plan facts of 6.12 still hold.
- Where the image digests of 6.3 are recorded, how long that place keeps them, and which API call proves the `check` result of 6.4.
- Which backup storage providers can meet 7.5, including how lifecycle expiry works with the protection it needs.
- Whether GitHub runners have the Chrome that `test:e2e` needs, and the size limit of a secret.
- Whether `docker compose pull` includes `tools` services, and how `up --wait` treats a service without a healthcheck.
- Better Auth's default rate limit for sign-up, and whether it marks the cookie `Secure` for an HTTPS base URL.
- Express's default body limit, and how the NestJS integration parses auth bodies.
- Whether Drizzle's migrator already takes a lock, and the `CREATE` rights on `public` in PostgreSQL 18.
- How `pg_dump` behaves with row-level security.- Brevo's DNS records, the port of the unprivileged nginx image, and whether Alpine packages `age` and an S3 client.
