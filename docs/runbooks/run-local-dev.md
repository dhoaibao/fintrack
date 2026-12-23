# Run local development

## Purpose

Run the web app, the API, the worker, and the admin app on a development machine, with PostgreSQL in Docker and transactional email through Brevo ([ADR-009](../decisions/ADR-009-transactional-email-brevo.md)).

| Process | Address |
| --- | --- |
| Web (Vite) | `http://localhost:5173`, proxying `/api` to the API |
| API | `http://localhost:3000/api` |
| Admin app (Vite) | `http://127.0.0.1:5174`, proxying `/api` to the API; [needs one variable](#use-the-admin-app-locally) |
| Worker | no HTTP port; connects to PostgreSQL |
| PostgreSQL | `127.0.0.1:5433` (user, password, and database are all `fintrack`) |

The credentials are throwaway values for local use. Do not reuse them anywhere else.

## Prerequisites

- Node.js 24.15 or later.
- Bun 1.5.0, the version in `packageManager` in `package.json`. It installs the dependencies and runs the scripts ([ADR-100](../decisions/ADR-100-bun-package-manager.md)), runs the API and the worker ([ADR-101](../decisions/ADR-101-bun-runtime.md)), and runs the tests ([ADR-102](../decisions/ADR-102-bun-test.md)); Node.js runs Vite and Playwright.
- Docker with Compose, with the daemon running.
- Free ports: 3000, 5173, 5174, and 5433.
- A Brevo API key (`BREVO_API_KEY`) and verified sender email (`EMAIL_FROM`) for live email verification in `bun run dev`.
- Google Chrome, only for the [browser end-to-end test](#run-the-browser-end-to-end-test).

## Steps

Run every command from the repository root. Keep the `run` in `bun run test` and `bun run build`: `bun test` and `bun build` are other commands, Bun's own test runner and bundler.

1. Install dependencies:

   ```sh
   bun install --frozen-lockfile
   ```

2. Start PostgreSQL and wait until it is healthy:

   ```sh
   docker compose -f infra/docker-compose.dev.yml up -d --wait
   ```

3. Give the API, the worker, and the migrator their environment variables. Do one of the following:

   - Create `.env` once and fill in `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `BREVO_API_KEY`, and `EMAIL_FROM` (outside production `TRUSTED_ORIGINS` defaults to `http://localhost:5173,http://127.0.0.1:5173`, or set it explicitly). Git ignores `.env`, and `bun run db:migrate` and `bun run dev` read it:

     ```sh
     cp -n .env.example .env
     ```

   Two more variables are optional and only for AI providers: `AI_MASTER_KEY` (64 hex characters, from `openssl rand -hex 32`), without which no provider key can be saved, and `AI_ALLOWED_ORIGINS`, a comma-separated list of origins such as `http://127.0.0.1:11434` for a local Ollama ([ADR-016](../decisions/ADR-016-ai-master-key-and-internal-providers.md)). Keep the master key: with another one, the saved provider keys cannot be read.

   - Or skip `.env` and put the variables in front of the commands in steps 4 and 5 (`bun run db:migrate` and the worker need only `DATABASE_URL`):

     ```sh
     DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run db:migrate
     DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack BETTER_AUTH_SECRET=replace-with-a-random-32-plus-character-secret BETTER_AUTH_URL=http://localhost:3000 BREVO_API_KEY=your-key EMAIL_FROM=noreply@example.com bun run dev
     ```

   A variable set in the shell takes precedence over `.env`. Bun expands `$NAME` in a value of `.env`, also inside single quotes, so write a literal `$` as `\$`.

4. Create or update the tables. Run it again whenever the repository gains a migration; neither the API nor the worker migrates on startup. Migrate before you start the worker, which uses the tables as soon as it starts:

   ```sh
   bun run db:migrate
   ```

5. Start the web app, the API, the worker, and the admin app. Open `http://localhost:5173` in your browser (using `localhost` so the cookie host matches `BETTER_AUTH_URL`). This keeps running until you press Ctrl+C:

   ```sh
   bun run dev
   ```

The worker creates recurring transactions, makes goal contributions, closes budget periods, splits the income of a plan on payday where the owner turned that on, and makes notifications and their email ([ADR-033](../decisions/ADR-033-recurring-and-period-job.md), [ADR-034](../decisions/ADR-034-recurring-rules-backend.md)). It runs once when it starts and then every hour, on the database in `DATABASE_URL`. In each workspace it first creates the transactions that recurring rules owe up to today, at most 100 for each rule, and then closes each period that ended before yesterday in the workspace's timezone, oldest first. A period waits while a rule still owes a date in it. A closed period cannot be opened again. Rules are managed on the recurring rules screen ([ADR-035](../decisions/ADR-035-recurring-rules-screen.md)). After the close, the split of income and the notifications follow in each workspace ([ADR-038](../decisions/ADR-038-notifications.md), [ADR-040](../decisions/ADR-040-budget-automation-rules.md)).

The button of a notification email starts with `BETTER_AUTH_URL`, which on a development machine is the API on port 3000, so it answers 404 there. Without that variable the worker sends its email with no link ([ADR-070](../decisions/ADR-070-email-templates.md#links-from-the-worker)).

To check UI components against `docs/DESIGN.md`, start the component gallery and open `http://127.0.0.1:5180/gallery.html`. It needs neither Docker nor the API, and it is not part of the production build.

```sh
bun run build && bun run --filter @fintrack/web gallery
```

To stop the services later, run the following command. The database volume is kept.

```sh
docker compose -f infra/docker-compose.dev.yml down
```

## Enable Google sign-in locally

1. In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), configure the consent screen and create a **Web application** OAuth client. While the Google app is in testing, add the Google account you will use as a test user. Register this exact authorized redirect URI: `http://localhost:3000/api/auth/callback/google`. Use the API origin in `BETTER_AUTH_URL`, not the Vite port.
2. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the ignored `.env`. Do not use a `VITE_` prefix, commit real values, or use the production OAuth client locally.
3. Apply the latest migrations and restart `bun run dev`. Open `http://localhost:5173/sign-in` or `/sign-up` using `localhost`, not `127.0.0.1`, so the browser sends the state and session cookies to the right host. Sign in with a verified Gmail or Google Workspace test account.

Remove both variables and restart to turn Google off. This does not delete linked accounts or data. A user who only signs in with Google needs another sign-in method, such as setting a password through the password reset flow while they still control the FinTrack email address. Setting just one variable fails API startup.

## Use the admin app locally

The admin app is a separate app with its own sign-in ([ADR-089](../decisions/ADR-089-admin-access.md)). Open it as `http://127.0.0.1:5174` and the main app as `http://localhost:5173`: cookies ignore the port, so one host name for both would share one session between them.

1. Set `ADMIN_ORIGIN=http://127.0.0.1:5174` in `.env`, then restart `bun run dev`. Without it the API refuses a sign-in from the admin address, and the sign-in screen says it cannot do the request.
2. Sign up in the main app and verify the email, if you have no account yet.
3. Make that account an admin. Run this once `bun run dev` or `bun run build` has built the API, with the account's address in place of `<EMAIL>`:

   ```sh
   (cd apps/api && bun --env-file=../../.env dist/auth/grant-admin.js <EMAIL>)
   ```

4. Open `http://127.0.0.1:5174` and sign in with the account's email and password.

Verify: the user list shows, with your account marked "Quản trị viên".

## Change the database schema

Each module describes its tables in `apps/api/src/<module>/<module>.schema.ts`. After changing one, generate a migration, then apply it with `bun run db:migrate`:

```sh
bun run build && bun run --cwd apps/api db:generate
```

When a column could be new or renamed, the command asks which. Keep `--cwd`: with `--filter`, the command has no terminal, so it prints an error, writes no migration, and still exits 0.

Commit the new files in `apps/api/drizzle/`, and do not edit them by hand. For SQL that Drizzle cannot generate, create an empty migration with `bun run --cwd apps/api db:generate --custom` and write it there.

## Verify

Keep `bun run dev` running and use a second terminal.

1. The API answers. Expected output: `{"status":"ok"}`.

   ```sh
   curl -fsS http://localhost:3000/api/health
   ```

2. The web dev server proxies to the API. Expected output: `{"status":"ok"}`.

   ```sh
   curl -fsS http://localhost:5173/api/health
   ```

3. The web page is served. Expected output: a line containing `<title>FinTrack</title>`.

   ```sh
   curl -fsS http://localhost:5173/ | grep '<title>FinTrack</title>'
   ```

4. In the `bun run dev` output, the worker has logged `pg-boss started` and `planning run scheduled every hour`. It also logs `created N recurring transaction(s)`, `made N goal contribution(s)`, `closed N budget period(s)`, `split the income of N budget plan(s)`, and `made N notification(s)` when it does any of them.

5. The tables exist. Expected output: one line for each table that the modules describe in `apps/api/src/<module>/<module>.schema.ts`, such as `budget_plans`, `debts`, `goals`, `notifications`, `recurring_rules`, `transactions`, and `workspaces`.

   ```sh
   docker compose -f infra/docker-compose.dev.yml exec -T postgres psql -U fintrack -d fintrack -Atc "select table_name from information_schema.tables where table_schema = 'public' order by 1"
   ```

6. An unknown API route answers in the shared error format. Expected output: `{"code":"NOT_FOUND","message":"Not Found"}`.

   ```sh
   curl -sS http://localhost:3000/api/nope
   ```

7. With a valid `BREVO_API_KEY` and `EMAIL_FROM` in `.env`, open `http://localhost:5173/sign-up`, create an account, open the verification link in your inbox, and confirm it returns to `/verify-email` and lands in the authenticated FinTrack shell.

8. The integration tests pass. They need only the services from step 2, not `bun run dev`. A running `bun run dev` can stay up; the build restarts its API and worker, because both write to the same build output. Each run creates its own database, named `fintrack_it_` plus a random suffix, drops it at the end, and leaves the one in `DATABASE_URL` unchanged. The database user must be allowed to create databases. An interrupted run drops its database too; only a killed one (SIGKILL) leaves it behind. Stop a run with Ctrl+C: after Ctrl+\ the prompt returns, but the tests go on and drop the database when they end ([ADR-102](../decisions/ADR-102-bun-test.md)).

   ```sh
   DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:integration
   ```

## Run the browser end-to-end test

The test signs up, verifies the email, adds a transaction, deletes it, undoes the deletion, and checks that the transaction is intact. It needs PostgreSQL from step 2, Google Chrome, and no `.env`. It starts its own API, web server, and admin server, keeps email in memory instead of sending it, and needs no Brevo key ([ADR-011](../decisions/ADR-011-e2e-email-capture.md)).

`bun run dev` can stay up: the test uses ports 3100, 5273, and 5274 and never touches the apps on 3000, 5173, and 5174 ([ADR-022](../decisions/ADR-022-e2e-beside-dev.md)). It builds first, into the folders that `bun run dev` uses, so the dev API and worker start again, and an open page may reload.

```sh
DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack bun run test:e2e
```

Each run creates its own database, named `fintrack_e2e_` plus a random suffix, drops it at the end, and leaves the one in `DATABASE_URL` unchanged. `DATABASE_URL` must point to a loopback host, and the database user must be allowed to create databases. A failed run keeps a trace in `apps/e2e/test-results/`. Stop a run with Ctrl+C, not Ctrl+\\: Playwright does not pass the latter on, so the test API may keep running, with its database.

During a run Vite warns that port 5273 `is in use on a wildcard address`. That is expected: the test itself holds `[::1]:5273` ([ADR-022](../decisions/ADR-022-e2e-beside-dev.md)).

Verify:

1. The command exits 0 and reports no failed test.
2. No test database is left. Expected output: `0`.

   ```sh
   docker compose -f infra/docker-compose.dev.yml exec -T postgres psql -U fintrack -d fintrack -Atc "select count(*) from pg_database where datname like 'fintrack_e2e_%'"
   ```

## Troubleshooting

- **`bun run test:e2e` stops with `... is already used, make sure that nothing is running on the port/url`.** Stop whatever uses port 3100, 5273, or 5274, such as an e2e run that did not end. The test never reuses a running server. The same applies to `EADDRINUSE` on `::1`: a program that listens only on the IPv6 loopback also has to stop (`ss -ltnp` shows it).
- **`bun run test:e2e` cannot find Chrome.** Install Google Chrome. The test does not use a browser downloaded by Playwright.
- **An interrupted `bun run test:e2e` left a database behind.** List the names with `docker compose -f infra/docker-compose.dev.yml exec -T postgres psql -U fintrack -d fintrack -Atc "select datname from pg_database where datname like 'fintrack_e2e_%'"`, and drop each one with `drop database "<name>" with (force)`.
- **A PostgreSQL already uses port 5432.** That is expected: this project uses 5433 so the other server can stay as it is.
- **Port 5433 is taken.** Start the services on another port with `POSTGRES_PORT=5434 docker compose -f infra/docker-compose.dev.yml up -d --wait`, and use the same port in `DATABASE_URL`. Compose does not read `POSTGRES_PORT` from the root `.env`.
- **The API, the worker, or `bun run db:migrate` stops with `Invalid environment: DATABASE_URL is required`.** Complete step 3.
- **One of them stops with `DATABASE_URL must be a URL that ends with a database name of letters, digits, _ or -`.** Name the database in the path, as in `.env.example`: at most 63 characters, with no percent escapes and no spaces around the URL. Percent-encode special characters in the password.
- **`bun run db:migrate` stops with `Connected to another database than the requested one`.** The server, or a proxy in front of it, put the connection in a database with another name. Nothing was migrated. Point `DATABASE_URL` at the database's own name.
- **The API logs `AI_MASTER_KEY is not set to 64 hex characters`, and saving a provider answers `AI_KEYS_UNAVAILABLE`.** Set the variable as in step 3 and restart the API. Everything else works without it.
- **The API stops with `AI_ALLOWED_ORIGINS must be a comma-separated list of http(s) origin URLs`.** Write each entry as scheme, host, and port only, in lowercase, without a path, a final `/`, or a default port.
- **The admin sign-in shows "Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại."** `ADMIN_ORIGIN` is not set, so the API refuses a sign-in from the admin address. Complete step 1 of [Use the admin app locally](#use-the-admin-app-locally).
- **A query fails because a relation does not exist.** Run `bun run db:migrate` (step 4).
- **The worker logs `budget close failed for workspace <id>`, `recurring creation failed for rule <id>` or `for workspace <id>`, or `finding the workspaces failed`.** The line names the error's type and code, never its message. The other workspaces and rules go on, and the next hourly run tries again. A period stays open while a failing rule owes a date in it; pause or delete the rule, or close the period by hand. If the code is `42P01` (missing table) or `23502` (a required value is missing), run `bun run db:migrate` (step 4).
- **The worker logs `paused recurring rule <id>`.** The rule's wallet or category is no longer valid. Reading the rule shows the reason; correct the rule, then resume it.
- **The worker logs `the start-up run was skipped`.** A run is already queued or active. After a crash this can be an orphaned run, which expires on its own; a later hourly run does the work.
- **The worker cannot connect.** Check `docker compose -f infra/docker-compose.dev.yml ps`; `postgres` must be `healthy`.
- **Port 3000, 5173, or 5174 is taken.** Free the port. The web and admin proxies expect the API on 3000, so changing `PORT` alone breaks `/api`, and neither dev server moves to another port by itself.
- **`bun install` or `bun add` reports `blocked by minimum-release-age`.** `bunfig.toml` rejects releases younger than one day. Choose an older version or wait; do not add an exemption.
- **You need an empty database.** `docker compose -f infra/docker-compose.dev.yml down -v` permanently deletes the local data.
