# Deploy production

## Purpose

Run FinTrack on a VPS that other services share, with images from the GitHub Container Registry (GHCR) and PostgreSQL in Docker ([ADR-060](../decisions/ADR-060-deploy-with-ghcr.md)).

Request path: browser → Cloudflare proxy → host nginx → `web` on `127.0.0.1:WEB_PORT` → `api` → `postgres`. The [admin app](#enable-the-admin-app), when it is on, has a path of its own: browser → Cloudflare Access → Cloudflare Tunnel → `cloudflared` → `admin` → `api`.

[`.github/workflows/docker-publish.yml`](../../.github/workflows/docker-publish.yml) builds `ghcr.io/<owner>/<repo>-api`, `-web`, and `-admin` on every push to `main`. It runs no tests first. It deploys them over SSH only while the repository variable `DEPLOY_ENABLED` is `true`; until step 10 sets it, the `deploy` job is skipped.

**There is no database backup.** The data lives only in the Docker volume `fintrack_postgres-data`. Never run `docker compose down -v` or `docker volume prune` on the server.

## Prerequisites

- A domain or subdomain on a Cloudflare zone.
- A VPS with nginx on the host, Docker Engine 25 or later with the Compose plugin, and a free loopback port (8080 by default; check with `sudo ss -ltn`).
- A Brevo API key and a sender on a domain that Brevo has verified.
- A GitHub plan that allows the `production` environment and its secrets for this repository. For a private repository this needs GitHub Pro or higher ([ADR-014](../decisions/ADR-014-production-deployment.md), point 7).
- The images are checked locally first: `bash infra/smoke-test.sh` builds them and runs the production Compose file with throwaway values.

## Steps

Replace `<DOMAIN>`, `<HOST>`, and `<PORT>` (the SSH port) with your own values. Pushing to `main` before the setup is done publishes the images and deploys nothing. Finish steps 1–9 before step 10 turns the deploy on.

1. **Deploy user**, on the server with sudo. Membership of the `docker` group gives root access to the whole host.

   ```sh
   sudo adduser --disabled-password --gecos '' deploy
   sudo usermod -aG docker deploy
   sudo install -d -o deploy -g deploy -m 750 /opt/fintrack
   ```

2. **SSH key**, used only for deploys. Create it on your machine and add the public half on the server:

   ```sh
   ssh-keygen -t ed25519 -N '' -C fintrack-deploy -f ./fintrack-deploy
   ```

   ```sh
   sudo install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
   sudo tee -a /home/deploy/.ssh/authorized_keys   # paste fintrack-deploy.pub, then Ctrl+D
   sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
   sudo chmod 600 /home/deploy/.ssh/authorized_keys
   ```

3. **Known hosts.** Record the server's key and compare its fingerprint with the one shown on the server itself:

   ```sh
   ssh-keyscan -p <PORT> <HOST> > known_hosts
   ssh-keygen -lf known_hosts
   ```

   ```sh
   ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub   # on the server
   ```

4. **Cloudflare.** Add a proxied `A` record for `<DOMAIN>` to the server's public IPv4. Under SSL/TLS > Origin Server, create an origin certificate for `<DOMAIN>`, and set the SSL/TLS mode to **Full (strict)**. Save the certificate and key on the server:

   ```sh
   sudo mkdir -p /etc/ssl/cloudflare
   sudo nano /etc/ssl/cloudflare/origin.pem
   sudo nano /etc/ssl/cloudflare/origin.key
   sudo chown root:root /etc/ssl/cloudflare/origin.pem /etc/ssl/cloudflare/origin.key
   sudo chmod 644 /etc/ssl/cloudflare/origin.pem
   sudo chmod 600 /etc/ssl/cloudflare/origin.key
   ```

   Nothing renews this certificate. Note its expiry date.

5. **Cloudflare address ranges**, on the server. nginx trusts `CF-Connecting-IP` only from them:

   ```sh
   sudo mkdir -p /etc/nginx/snippets
   { curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6; echo; } \
     | sed -n 's/^..*/set_real_ip_from &;/p' \
     | sudo tee /etc/nginx/snippets/cloudflare-real-ip.conf
   ```

   Run it again when Cloudflare changes its ranges, then reload nginx.

6. **nginx site.** Copy [`infra/nginx/fintrack.conf.example`](../../infra/nginx/fintrack.conf.example) to the server as `/etc/nginx/sites-available/fintrack`, replace `fintrack.example.com` with `<DOMAIN>` in an editor, and change `8080` if `WEB_PORT` differs. Then:

   ```sh
   sudo ln -sf /etc/nginx/sites-available/fintrack /etc/nginx/sites-enabled/fintrack
   sudo nginx -t && sudo systemctl reload nginx
   ```

7. **Firewall.** Allow only SSH, 80, and 443. Docker publishes ports around UFW, which is why `web` listens on the loopback address and no other service publishes a port.

8. **`ENV_FILE`**: the server's `.env`. Create each secret with `openssl rand -hex 32`.

   ```sh
   POSTGRES_PASSWORD=<hex secret>
   BETTER_AUTH_SECRET=<hex secret>
   BETTER_AUTH_URL=https://<DOMAIN>
   BREVO_API_KEY=<key>
   EMAIL_FROM=<sender address>
   AI_MASTER_KEY=<hex secret>
   AI_ALLOWED_ORIGINS=
   WEB_PORT=8080
   ```

   - `POSTGRES_PASSWORD` is part of a URL, so use hex only. PostgreSQL reads it only when the volume is empty; changing it later also needs `ALTER ROLE fintrack PASSWORD …` in the database.
   - `AI_MASTER_KEY` may stay empty; AI providers are then off. Losing or changing it makes the saved provider keys unreadable, so keep a copy in a password manager.
   - Put single quotes around a value that holds `$` or `#`.
   - Do not add `IMAGE_TAG` or `IMAGE_PREFIX`; the workflow appends them.

9. **GitHub environment.** In the repository settings, create the environment `production`, limit its deployment branches to `main`, and add these environment secrets:

   | Secret | Value |
   | --- | --- |
   | `SSH_HOST` | `<HOST>` |
   | `SSH_USER` | `deploy` |
   | `SSH_PORT` | `<PORT>`; may be left out for 22 |
   | `SSH_PRIVATE_KEY` | the content of `fintrack-deploy` |
   | `SSH_KNOWN_HOSTS` | the content of `known_hosts` from step 3 |
   | `DEPLOY_PATH` | `/opt/fintrack` |
   | `ENV_FILE` | the whole text of step 8 |

   Then delete the local copies of the private key.

10. **Turn the deploy on, and deploy.** In the repository settings, under Secrets and variables > Actions > Variables, add the **repository** variable `DEPLOY_ENABLED` with the value `true`; a variable of the environment does not work. Then push to `main`. If the head of `main` is pushed already, open Actions > docker-publish > Run workflow on `main` instead, with `image_tag` as `sha-` and the first 7 characters of that commit; its push run must have built the images. The run uploads the Compose file and `.env`, migrates, and starts the services. In GitHub, check that the three packages are private; a public package cannot be made private again.

11. **Your account.** Sign up on `https://<DOMAIN>` and verify the email. Sign-up is open to anyone.

### Enable Google sign-in

1. In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), configure consent and create a **Web application** OAuth client for production. Register `https://<DOMAIN>/api/auth/callback/google` exactly. For a consent screen still in testing, add the Google test accounts; use a separate client for local development.
2. On an existing host, update the nginx site from step 6 and reload it before enabling Google. Both repository nginx configurations exclude the callback from request logging. If you use another proxy or upstream log collector, configure it not to record the callback query, which carries the temporary authorization code and OAuth state.
3. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the production `ENV_FILE` secret and deploy through the normal workflow. This migrates the database and recreates the API. Keep both values server-side and never put them in a Vite variable or in Git. Verify `GET /api/auth-config` returns `{"google":true}` and test sign-in with a verified Gmail or Google Workspace account.

Remove both variables from `ENV_FILE` and redeploy to disable Google. Setting only one stops the API from starting. Links and financial data remain, but users who only use Google need an alternative, such as password reset if they still control the FinTrack mailbox. No Google client secret is needed for that password flow.

### Enable the admin app

The admin app runs on its own host name, `admin.<DOMAIN>` here, under the Compose profile `admin`. `<DOMAIN>` must be the root of the Cloudflare zone, because the free edge certificate covers one level below it. The server's nginx has no part in it: a Cloudflare Tunnel is the only way in ([ADR-088](../decisions/ADR-088-admin-tunnel.md)). Do the steps in this order, so that the host name never answers without Access.

1. **Access application.** In Cloudflare Zero Trust, add a self-hosted Access application for `admin.<DOMAIN>` with a policy that allows only the admins' email addresses.
2. **Tunnel.** Create a Cloudflare Tunnel and copy its token. Do not run the install command that Cloudflare shows; Compose runs `cloudflared`. First delete any `A` or `AAAA` record that already exists for `admin.<DOMAIN>`. Then give the tunnel the public host name `admin.<DOMAIN>` with the service `http://admin:8080`, and in that host name's Access settings turn **Protect with Access** on for the application of step 1.
3. **Outbound firewall.** If the server restricts outgoing traffic, allow TCP ports 7844 and 443. Open no incoming port.
4. **`ENV_FILE`.** Add to the secret:

   ```sh
   ADMIN_ORIGIN=https://admin.<DOMAIN>
   CLOUDFLARE_TUNNEL_TOKEN=<token of step 2>
   COMPOSE_PROFILES=admin
   ```

   Whoever holds the token can run the tunnel. If it leaks, rotate it in Cloudflare, change this line, and deploy.

5. **Deploy.** In GitHub, check that the `-admin` package is private; a public package cannot be made private again.
6. [Make the first admin](grant-admin.md).

Verify:

1. On the server, as `deploy` (from your own account, `sudo -iu deploy`): `admin` and `cloudflared` are `healthy`.

   ```sh
   cd /opt/fintrack && docker compose ps
   ```

2. In Cloudflare, the public host name of the tunnel shows Protect with Access on. A healthy `cloudflared` does not show it.
3. In a private window, `https://admin.<DOMAIN>` asks for Cloudflare Access before it shows anything.
4. From another machine, the server's own address does not serve the admin app, and the main site does not serve the admin routes:

   ```sh
   curl -sk --resolve admin.<DOMAIN>:443:<server public IP> https://admin.<DOMAIN>/ | grep -c 'FinTrack Quản trị'    # 0
   curl -s -o /dev/null -w '%{http_code}\n' https://<DOMAIN>/api/admin/users                                        # 404
   ```

5. After you sign in to the admin app, the newest rate-limit key starts with your own public address (step 4 of [Verify](#verify)). This shows that the tunnel passes your address on.

To switch the admin app off, remove the three values from `ENV_FILE`, deploy, and then on the server, as `deploy`, remove the two containers that are left:

```sh
cd /opt/fintrack && docker compose --profile admin rm -sf admin cloudflared
```

Switch it off this way **before** rolling back to a release older than the admin app, which has no admin image. To close the way in at once, delete the tunnel's public host name in Cloudflare.

### Deploy again

With the deploy on, push to `main`. A run whose commit is no longer the head of `main` deploys nothing.

### Turn the deploy off

Delete the variable `DEPLOY_ENABLED`, or give it another value. Later runs still publish the images and skip the `deploy` job, manual runs included. What runs on the server stays as it is. A `deploy` job that already started is not stopped; cancel it in GitHub.

### Roll back

With the deploy on, in GitHub, open Actions > docker-publish > Run workflow on `main`, and give `image_tag` as `sha-<7 hex>` of an earlier release. It builds nothing.

- The Compose file comes from the head of `main`, not from the earlier release.
- Migrations are never reverted. An earlier release must be able to work with the newer schema.
- Releases before [ADR-101](../decisions/ADR-101-bun-runtime.md) run on Node.js, later ones on Bun. The Compose file starts both.

### Known limits

- GitHub keeps one waiting run per concurrency group. The newest commit can stay undeployed, shown as a cancelled run; start a manual run with its `sha-` tag.
- A failed deploy is not rolled back. The server keeps what the failed run left; read the logs, then fix forward or roll back.
- Nothing removes old images from GHCR. Delete old versions by hand in the package settings.
- With the admin app on, a deploy also waits for the tunnel to connect. If Cloudflare cannot be reached, the token is wrong, or the port is blocked, the `deploy` job fails although the main app was already updated. Fix the tunnel, or switch the admin app off.
- Nothing raises the `cloudflared` version. Change its tag in `infra/docker-compose.yml` now and then; Cloudflare supports releases up to a year older than the newest.
- The deploy runs `docker image prune -f`, which removes dangling images of every project on the host.
- The services connect as the database superuser, and there is no row-level security ([ADR-060](../decisions/ADR-060-deploy-with-ghcr.md)).

## Verify

1. HTTPS answers, and HTTP redirects:

   ```sh
   curl -s https://<DOMAIN>/api/health    # {"status":"ok"}
   curl -sI http://<DOMAIN>/ | head -1    # 301
   ```

2. From another machine, the app port does not answer:

   ```sh
   curl -m 5 -sI http://<server public IP>:8080/ || echo closed
   ```

3. On the server, as `deploy`: every service is `healthy`.

   ```sh
   cd /opt/fintrack && docker compose ps
   ```

4. After you sign in once, the newest rate-limit keys start with your own public address, not a Cloudflare or Docker one:

   ```sh
   cd /opt/fintrack && docker compose exec -T postgres psql -U fintrack -d fintrack \
     -c 'select key from rate_limits order by last_request desc limit 3'
   ```

## Troubleshooting

- **The `deploy` job is skipped:** the repository variable `DEPLOY_ENABLED` is not `true`, the run is not on `main`, or `main` has a newer commit.
- **`docker compose pull` is denied:** link each package to the repository (package settings > Manage Actions access). If a server pull is still denied, log in on the server with a classic token that has only `read:packages`.
- **`up --wait` times out:** the job prints the states and the last log lines. On the server, `docker compose logs --tail 100 api worker web` shows more. A variable missing from `ENV_FILE` stops Compose before anything starts and names it.
- **`cloudflared` never becomes healthy:** the token is missing or wrong, or outgoing port 7844 is blocked. On the server, `docker compose logs --tail 50 cloudflared` says which.
- **The admin host answers 502:** the service of the tunnel's public host name must be `http://admin:8080`.
- **Admin sign-in says it cannot do the request:** `ADMIN_ORIGIN` must be exactly the address in the browser, with `https://` and no final `/`.
- **`migrate` fails:** the new containers are not started. Fix the migration in a new commit; do not edit one that already ran.
- **The API cannot log in to PostgreSQL:** `POSTGRES_PASSWORD` differs from the one the volume was created with (step 8).
- **`nginx -t` reports `unknown directive "http2"`:** nginx is older than 1.25.1. Remove that line and write `listen 443 ssl http2;`.
- **`nginx -t` reports an invalid number of arguments:** pasting into a terminal added a `\` before a `;`.
- **Browsers show a certificate error:** the DNS record is not proxied. **A redirect loop:** the SSL/TLS mode is Flexible instead of Full (strict).
