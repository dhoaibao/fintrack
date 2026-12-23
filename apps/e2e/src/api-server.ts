// Test-only HTTP entry for the browser e2e (ADR-011). It runs the built API on
// its own throwaway database and keeps outgoing email in memory. It lives
// outside apps/api, so no production build contains it.
import { randomBytes } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type {
  EmailMessage,
  EmailSender,
} from '@fintrack/api/dist/notification/email-sender.js';
import pg from 'pg';

const HOST = '127.0.0.1';
// Not the ports of `bun run dev`, which can stay up (ADR-022). The web server
// of the e2e proxies /api to this one: see apps/web/vite.config.ts.
const PORT = 3100;
const WEB_PORT = 5273;
// The admin app, by address and not by name, so that its cookie stays apart
// from the one of the web app on `localhost` (apps/admin/vite.config.ts).
const ADMIN_ORIGIN = 'http://127.0.0.1:5274';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/** The one Express method this file uses, so it needs no Express types. */
interface ExpressRoutes {
  get(
    path: string,
    handler: (
      request: { query: Record<string, unknown> },
      response: {
        json(body: unknown): void;
        status(code: number): { json(body: unknown): void };
      },
    ) => void,
  ): void;
}

function refuse(reason: string): never {
  console.error(`Refusing to start the e2e API: ${reason}`);
  process.exit(1);
}

if (process.env.NODE_ENV === 'production') {
  refuse('NODE_ENV is production');
}
const serverUrl = process.env.DATABASE_URL;
if (!serverUrl) {
  refuse('DATABASE_URL is not set');
}

// Both parsers quote the whole value, password included, in their errors, so
// neither error may reach the log. Ask pg for the host: a query parameter can
// override the one in the URL.
function parseServerUrl(value: string) {
  try {
    const { host } = new pg.Client({ connectionString: value });
    return { url: new URL(value), host };
  } catch {
    refuse('DATABASE_URL is not a valid URL');
  }
}
const databaseServer = parseServerUrl(serverUrl);
if (!LOOPBACK_HOSTS.has(databaseServer.host)) {
  refuse('DATABASE_URL must point to a loopback host');
}

// This process makes all of its auth and email settings. Better Auth also reads
// variables of its own, some of which override what the API passes
// (BETTER_AUTH_SECRETS replaces the signing key), so drop every inherited one.
// The Google client settings go too: a shell that exports one of them would
// stop the API from starting, and both would turn Google on in these tests.
for (const name of Object.keys(process.env)) {
  if (/^(BETTER_AUTH|AUTH|GOOGLE_CLIENT)_/.test(name)) {
    delete process.env[name];
  }
}
Object.assign(process.env, {
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  BETTER_AUTH_URL: `http://localhost:${PORT}`,
  TRUSTED_ORIGINS: `http://localhost:${WEB_PORT}`,
  ADMIN_ORIGIN,
  // No email leaves this process, so these only have to pass validation.
  BREVO_API_KEY: 'e2e-unused-key',
  EMAIL_FROM: 'e2e@example.test',
  // Lets a test store provider keys. A call to a provider does not go through
  // `fetch`, so the block below misses it: no test may test a connection,
  // unless its address is https://localhost, which is refused before anything
  // is opened (ADR-022). A parse calls no provider: a fake model stands in.
  AI_MASTER_KEY: randomBytes(32).toString('hex'),
  AI_ALLOWED_ORIGINS: '',
});

// Nothing in this process may reach the network, Brevo included. Installed
// before the API is imported so that no module can keep the real fetch.
globalThis.fetch = () =>
  Promise.reject(new Error('Outbound requests are blocked in the e2e API'));

const { AppModule } = await import('@fintrack/api/dist/app.module.js');
const { createApp } = await import('@fintrack/api/dist/bootstrap.js');
const { runMigrations } =
  await import('@fintrack/api/dist/database/run-migrations.js');
const { EMAIL_SENDER } =
  await import('@fintrack/api/dist/notification/email-sender.js');
const { NotificationCenterService } =
  await import('@fintrack/api/dist/notification/notification-center.service.js');
const { AdminUsersService } =
  await import('@fintrack/api/dist/admin/admin-users.service.js');
const { UserAccountsService } =
  await import('@fintrack/api/dist/auth/user-accounts.service.js');
const { AiProviderService } =
  await import('@fintrack/api/dist/ai/ai-provider.service.js');

type Parse = InstanceType<typeof AiProviderService>['parseWithChain'];
type ParseContext = Parameters<Parse>[1];

/**
 * What a provider would answer for one item of the sentences that the tests
 * type, such as "lẩu 420k chia 4" or "lunch 2.5m yesterday". The only words it
 * knows the category of are "grab".
 */
function readItem(text: string, { today, categories }: ParseContext) {
  const amount = /(?:^|\s)(\d+(?:\.\d+)?)([km])(?=\s|$)/u.exec(text);
  const split = /(?:^|\s)(chia (\d+))(?=\s|$)/u.exec(text);
  const yesterday = /(?:^|\s)yesterday(?=\s|$)/u.exec(text);
  const merchant = [amount, split, yesterday]
    .reduce((left, found) => left.replace(found?.[0] ?? '', ' '), text)
    .split(/\s+/u)
    .filter(Boolean)
    .join(' ');
  const total = amount
    ? BigInt(Number(amount[1]) * (amount[2] === 'm' ? 1_000_000 : 1000))
    : null;
  const day = new Date(`${today}T00:00:00Z`);
  if (yesterday) day.setUTCDate(day.getUTCDate() - 1);
  const category =
    merchant === 'grab'
      ? categories.find(({ name }) => name === 'Ăn uống')
      : undefined;
  const people = split ? Number(split[2]) : 0;
  const mine =
    split && total !== null
      ? { totalAmount: total, peopleCount: people }
      : null;

  return {
    kind: 'expense' as const,
    amount: total,
    merchant: merchant || null,
    categoryId: category?.id ?? null,
    walletId: null,
    occurredAt: day.toISOString().slice(0, 10),
    split: null,
    confidence: 0.9,
    question: mine && {
      text: `“${split![1]}” nghĩa là gì?`,
      options: [
        {
          label: 'Phần tôi',
          values: { amount: total! / BigInt(people), split: mine },
        },
        { label: 'Cả bữa', values: { amount: total!, split: null } },
      ],
    },
  };
}

async function runOn(
  connectionString: string,
  statement: string,
  values?: string[],
) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await client.query<{ name?: string }>(statement, values);
    return result.rows;
  } finally {
    await client.end();
  }
}

/**
 * Takes [::1]:port and passes each connection on to 127.0.0.1:port. The browser
 * and the web proxy use `localhost`, which can mean either address, and the
 * servers listen on 127.0.0.1 only. Without this, another program on [::1]
 * would receive their traffic. Fails when something else already listens there.
 */
function claimIpv6Loopback(port: number) {
  const forwarder = createServer((incoming) => {
    const outgoing = connect(port, HOST);
    incoming.on('error', () => outgoing.destroy());
    outgoing.on('error', () => incoming.destroy());
    incoming.pipe(outgoing).pipe(incoming);
  });
  return new Promise<void>((resolve, reject) => {
    forwarder.once('error', (error: NodeJS.ErrnoException) => {
      // Without an IPv6 loopback, nothing else can listen there either.
      if (error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT') {
        resolve();
      } else {
        reject(error);
      }
    });
    forwarder.listen(port, '::1', () => resolve());
  });
}

// DATABASE_URL is only used to connect: nothing in that database is changed.
const databaseName = `fintrack_e2e_${randomBytes(8).toString('hex')}`;
const databaseUrl = new URL(databaseServer.url);
databaseUrl.pathname = `/${databaseName}`;
const quotedName = pg.escapeIdentifier(databaseName);

// This fails if the name is taken, so the drop below can only ever remove a
// database that this process created.
const created = runOn(serverUrl, `create database ${quotedName}`);

let app: Awaited<ReturnType<typeof createApp>> | undefined;
let stopping: Promise<void> | undefined;

function stop(exitCode: number) {
  stopping ??= (async () => {
    let code = exitCode;
    // Dropping the database under a running startup would cut its connections
    // and crash the process, so let the startup finish first.
    await started;
    try {
      await app?.close();
    } catch (error) {
      console.error(error);
      code = 1;
    }
    try {
      // A failed create leaves nothing of ours to drop.
      await created.then(() =>
        runOn(serverUrl!, `drop database ${quotedName} with (force)`),
      );
    } catch (error) {
      console.error(`Could not drop ${databaseName}`, error);
      code = 1;
    }
    process.exit(code);
  })();
}

async function start() {
  await created;
  // Connection options can override the path, so check before any DDL.
  const [row] = await runOn(
    databaseUrl.href,
    'select current_database() as name',
  );
  if (row?.name !== databaseName) {
    throw new Error('DATABASE_URL does not lead to the new e2e database');
  }
  await runMigrations(databaseUrl.href);
  process.env.DATABASE_URL = databaseUrl.href;

  // abortOnError would exit at once and leave the database behind.
  app = await createApp(AppModule, {
    abortOnError: false,
    forceCloseConnections: true,
  });

  // Better Auth calls send() on this same instance for every email.
  const emails: EmailMessage[] = [];
  app.get<EmailSender>(EMAIL_SENDER).send = (message) => {
    emails.push(message);
    return Promise.resolve();
  };

  // No call reaches a provider from here (see the block on `fetch` above), so
  // this stands in for the providers of every workspace.
  const profile = {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Model e2e',
    timeoutMs: 1000,
  };
  app.get(AiProviderService).parseWithChain = (_workspaceId, context) =>
    Promise.resolve({
      success: {
        profile,
        items: context.items.map((text) => readItem(text, context)),
      },
      firstFailed: false,
      tried: [{ profile, outcome: 'success', httpStatus: 200 }],
    });

  // Outside the /api prefix, so the web dev proxy never forwards it.
  const server = app.getHttpAdapter().getInstance() as ExpressRoutes;
  server.get('/__e2e/emails', (request, response) => {
    response.json(emails.filter((email) => email.to === request.query.to));
  });

  // Moves the day a workspace's budget starts, so a browser test can have an
  // ended period that belongs to its plan. Only this process reaches the e2e
  // database, so a test cannot change it any other way.
  server.get('/__e2e/budget-start-day', (request, response) => {
    const { workspaceId, effectiveFrom } = request.query;
    if (
      typeof workspaceId !== 'string' ||
      typeof effectiveFrom !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)
    ) {
      response.status(400).json({ error: 'workspaceId and effectiveFrom' });
      return;
    }
    runOn(
      databaseUrl.href,
      'update budget_start_days set effective_from = $2 where workspace_id = $1',
      [workspaceId, effectiveFrom],
    ).then(
      () => response.json({ ok: true }),
      (error: unknown) => {
        console.error(error);
        response.status(500).json({ ok: false });
      },
    );
  });

  // Takes the mark of a verified address back, so a browser test can see what an
  // unverified one sees while signed in: no route of the product leads there.
  server.get('/__e2e/email-unverified', (request, response) => {
    const { email } = request.query;
    if (typeof email !== 'string') {
      response.status(400).json({ error: 'email' });
      return;
    }
    runOn(
      databaseUrl.href,
      'update users set email_verified = false where email = $1',
      [email],
    ).then(
      () => response.json({ ok: true }),
      (error: unknown) => {
        console.error(error);
        response.status(500).json({ ok: false });
      },
    );
  });

  // What the worker's hourly run does for one workspace: no worker runs here,
  // and no test can wait an hour. Its emails land in the capture above.
  const center = app.get(NotificationCenterService);
  server.get('/__e2e/notifications-run', (request, response) => {
    const { workspaceId } = request.query;
    if (typeof workspaceId !== 'string') {
      response.status(400).json({ error: 'workspaceId' });
      return;
    }
    center
      .checkWorkspace(workspaceId)
      .then(async (made) => {
        const emails = await center.sendPendingEmails(workspaceId);
        response.json({ made, ...emails });
      })
      .catch((error: unknown) => {
        console.error(error);
        response.status(500).json({ ok: false });
      });
  });

  // Makes an admin as the command `grant-admin.js` does: the same service, so
  // the same rules and audit row, and no actor.
  const accounts = app.get(UserAccountsService);
  const adminUsers = app.get(AdminUsersService);
  server.get('/__e2e/grant-admin', (request, response) => {
    const { email } = request.query;
    if (typeof email !== 'string') {
      response.status(400).json({ error: 'email' });
      return;
    }
    accounts
      .findIdByEmail(email)
      .then(async (userId) => {
        if (!userId) {
          response.status(404).json({ ok: false });
          return;
        }
        await adminUsers.act('grant-admin', null, userId);
        response.json({ ok: true });
      })
      .catch((error: unknown) => {
        console.error(error);
        response.status(500).json({ ok: false });
      });
  });

  // Before listening: the health check on HOST tells Playwright to go on.
  await claimIpv6Loopback(WEB_PORT);
  await claimIpv6Loopback(PORT);
  await app.listen(PORT, HOST);
}

const started = start().catch((error: unknown) => {
  console.error(error);
  stop(1);
});

// Registered in the same turn that starts the create, so that no signal can
// leave the database behind.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT'] as const) {
  process.on(signal, () => stop(0));
}
