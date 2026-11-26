# Run local development

## Purpose

Run the web app, the API, and the worker on a development machine, with PostgreSQL and Mailpit in Docker.

| Process | Address |
| --- | --- |
| Web (Vite) | `http://localhost:5173`, proxying `/api` to the API |
| API | `http://localhost:3000/api` |
| Worker | no HTTP port; connects to PostgreSQL |
| PostgreSQL | `127.0.0.1:5433` (user, password, and database are all `fintrack`) |
| Mailpit | SMTP on `127.0.0.1:1025`, web UI on `http://localhost:8025` |

The credentials are throwaway values for local use. Do not reuse them anywhere else.

## Prerequisites

- Node.js 24.15 or later.
- pnpm 12.15.0, the version in `packageManager` in `package.json`.
- Docker with Compose, with the daemon running.
- Free ports: 3000, 5173, 5433, 1025, and 8025.

## Steps

Run every command from the repository root.

1. Install dependencies:

   ```sh
   pnpm install --frozen-lockfile
   ```

2. Start PostgreSQL and Mailpit, and wait until both are healthy:

   ```sh
   docker compose -f infra/docker-compose.dev.yml up -d --wait
   ```

3. Give the worker its `DATABASE_URL`. Do one of the following:

   - Create `.env` once. Git ignores it, and `pnpm dev` reads it:

     ```sh
     cp -n .env.example .env
     ```

   - Or skip `.env` and put the variable in front of the command in step 4:

     ```sh
     DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm dev
     ```

   A variable set in the shell takes precedence over `.env`.

4. Start the web app, the API, and the worker. This keeps running until you press Ctrl+C:

   ```sh
   pnpm dev
   ```

To check UI components against the design canvas, start the component gallery and open `http://127.0.0.1:5180/gallery.html`. It needs neither Docker nor the API, and it is not part of the production build.

```sh
pnpm build && pnpm --filter @fintrack/web gallery
```

To stop the services later, run the following command. The database volume is kept.

```sh
docker compose -f infra/docker-compose.dev.yml down
```

## Verify

Keep `pnpm dev` running and use a second terminal.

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

4. The Mailpit UI is up. Expected output: `200`.

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8025/
   ```

5. In the `pnpm dev` output, the worker has logged `pg-boss started`.

6. The worker integration tests pass. They need only the services from step 2, not `pnpm dev`. Stop `pnpm dev` first, because both write to the same build output.

   ```sh
   DATABASE_URL=postgres://fintrack:fintrack@127.0.0.1:5433/fintrack pnpm test:integration
   ```

## Troubleshooting

- **A PostgreSQL already uses port 5432.** That is expected: this project uses 5433 so the other server can stay as it is.
- **Port 5433 is taken.** Start the services on another port with `POSTGRES_PORT=5434 docker compose -f infra/docker-compose.dev.yml up -d --wait`, and use the same port in `DATABASE_URL`. Compose does not read `POSTGRES_PORT` from the root `.env`.
- **The worker stops with `DATABASE_URL is required to start the worker`.** Complete step 3.
- **The worker cannot connect.** Check `docker compose -f infra/docker-compose.dev.yml ps`; `postgres` must be `healthy`.
- **Port 3000 or 5173 is taken.** Free the port. The web proxy expects the API on 3000, so changing `PORT` alone breaks `/api`, and the web server does not move to another port by itself.
- **`pnpm install` reports `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`.** `pnpm-workspace.yaml` rejects releases younger than one day. Choose an older version or wait; do not add an exemption.
- **You need an empty database.** `docker compose -f infra/docker-compose.dev.yml down -v` permanently deletes the local data.
