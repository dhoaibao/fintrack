import { createServer, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { format } from 'node:util';
import {
  aiProviderSchema,
  aiProvidersSchema,
  quickAddParseSchema,
  type AiProvider,
  type QuickAddParseWire,
} from '@fintrack/shared';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { aiParses, correctionExamples } from '../../src/ai/ai.schema.js';
import { AppModule } from '../../src/app.module.js';
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { merchantRules } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

const MASTER_KEY = 'c3'.repeat(32);
const PASSWORD = 'Password123!';
const MARKER = 'MOCK-BODY-MARKER';

type Reply = (res: ServerResponse, body: string) => void;

interface SentContext {
  today: string;
  wallets: Record<string, string>[];
  categories: Record<string, string>[];
  items: string[];
  examples?: { text: string; corrected: Record<string, unknown> }[];
}

const sentContext = (body: string) =>
  JSON.parse(
    (JSON.parse(body) as { messages: { content: string }[] }).messages[1]!
      .content,
  ) as SentContext;

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const completion = (res: ServerResponse, items: unknown[]) =>
  send(res, 200, {
    id: MARKER,
    choices: [
      {
        finish_reason: 'stop',
        message: { content: JSON.stringify({ items }) },
      },
    ],
  });

/** One valid item for each item sent, named after the provider that read it. */
function reads(
  name: string,
  changes: (index: number) => Record<string, unknown> = () => ({}),
): Reply {
  return (res, body) => {
    const { today, wallets, categories, items } = sentContext(body);
    completion(
      res,
      items.map((_text, index) => ({
        kind: 'expense',
        amount: '52000',
        merchant: `read by ${name}`,
        categoryId: categories.find((c) => c.kind === 'expense')!.id,
        walletId: wallets[0]!.id,
        occurredAt: today,
        split: null,
        confidence: 0.8,
        question: null,
        ...changes(index),
      })),
    );
  };
}

const fails =
  (status: number): Reply =>
  (res) =>
    send(res, status, { error: MARKER });

const silent: Reply = () => {};

/** Answers only when the test says so. */
function held(name: string) {
  let release: () => void = () => {};
  let arrived: () => void = () => {};
  const waiting = new Promise<void>((done) => (arrived = done));
  const reply: Reply = (res, body) => {
    release = () => reads(name)(res, body);
    arrived();
  };
  return { reply, waiting, release: () => release() };
}

describe('Quick add with AI providers', () => {
  const logged: string[] = [];
  const keep = (...parts: unknown[]) => {
    logged.push(format(...parts));
  };
  const logger: LoggerService = {
    log: keep,
    error: keep,
    warn: keep,
    debug: keep,
    verbose: keep,
    fatal: keep,
  };
  // A range that no other file uses: the rate limit counts in the database,
  // which the files share.
  const uniqueIp = createIpAllocator('198.19.0', 10);
  const apps: INestApplication[] = [];
  let app: INestApplication;
  let db: Db;

  // The providers on this machine: the first part of the path says which one.
  const replies = new Map<string, Reply>();
  const requests: { name: string; headers: string; body: string }[] = [];
  const mock = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      const name = req.url!.split('/')[1]!;
      requests.push({ name, headers: JSON.stringify(req.headers), body });
      (replies.get(name) ?? reads(name))(res, body);
    });
  });
  let origin: string;
  /** Allowed, with nothing listening: a connection to it is refused. */
  let closedOrigin: string;

  const listen = async (server: ReturnType<typeof createServer>) => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as { port: number };
    return `http://127.0.0.1:${port}`;
  };

  async function startApp(masterKey: string) {
    vi.stubEnv('AI_MASTER_KEY', masterKey);
    vi.stubEnv('AI_ALLOWED_ORIGINS', `${origin},${closedOrigin}`);
    try {
      const started = await createApp(AppModule, { logger });
      await started.init();
      apps.push(started);
      return started;
    } finally {
      vi.unstubAllEnvs();
    }
  }

  beforeAll(async () => {
    origin = await listen(mock);
    const closed = createServer();
    closedOrigin = await listen(closed);
    await new Promise((done) => closed.close(done));
    app = await startApp(MASTER_KEY);
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    mock.closeAllConnections();
    mock.close();
    await Promise.all(apps.map((started) => started.close()));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    replies.clear();
    requests.length = 0;
  });

  async function createMember() {
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name: 'Parser',
      ip: uniqueIp(),
    });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const wallets = (await agent.get(`${base}/wallets`).expect(200)).body
      .wallets as { id: string }[];
    const categories = (await agent.get(`${base}/categories`).expect(200)).body
      .categories as { id: string; kind: string }[];
    const expense = categories.filter(({ kind }) => kind === 'expense');
    const keys: string[] = [];

    const member = {
      agent,
      email: user.email,
      userId: user.id,
      workspaceId,
      base,
      keys,
      cashId: wallets[0]!.id,
      /** Not the first one, which is what the mock chooses. */
      otherCategoryId: expense[1]!.id,

      /** A profile at the end of the chain that calls the mock as `name`. */
      async add(name: string, changes: Record<string, unknown> = {}) {
        const apiKey = `sk-secret-${randomUUID()}`;
        keys.push(apiKey);
        const res = await agent
          .post(`${base}/ai-providers`)
          .send({
            protocol: 'openai',
            name,
            baseUrl: `${origin}/${name}`,
            model: 'gpt-test',
            apiKey,
            timeoutMs: 5000,
            ...changes,
          })
          .expect(201);
        return aiProviderSchema.parse(res.body);
      },

      async profiles() {
        const res = await agent.get(`${base}/ai-providers`).expect(200);
        return aiProvidersSchema.parse(res.body).providers;
      },

      requestParse(text: string) {
        return agent.post(`${base}/quick-add/parses`).send({ text });
      },

      async parse(text: string) {
        const res = await member.requestParse(text).expect(201);
        quickAddParseSchema.parse(res.body);
        return res.body as QuickAddParseWire;
      },

      /** Saves every item as it was parsed, with these changes. */
      save(parse: QuickAddParseWire, changes: Record<string, unknown> = {}) {
        return agent.post(`${base}/quick-add/parses/${parse.id}/save`).send({
          items: parse.items.map(({ parsed }, index) => ({
            index,
            option: null,
            kind: parsed.kind,
            amount: parsed.amount,
            title: parsed.merchant,
            categoryId: parsed.categoryId,
            walletId: parsed.walletId ?? wallets[0]!.id,
            occurredAt: parsed.occurredAt,
            split: parsed.split,
            ...changes,
          })),
        });
      },

      async record(parseId: string) {
        const [row] = await db
          .select()
          .from(aiParses)
          .where(
            and(
              eq(aiParses.workspaceId, workspaceId),
              eq(aiParses.id, parseId),
            ),
          );
        return row!;
      },

      examples() {
        return db
          .select()
          .from(correctionExamples)
          .where(eq(correctionExamples.workspaceId, workspaceId));
      },
    };
    return member;
  }

  const lastCalls = (profiles: AiProvider[]) =>
    profiles.map(({ lastCall }) =>
      lastCall ? [lastCall.outcome, lastCall.httpStatus] : null,
    );

  const calledNames = () => requests.map(({ name }) => name);

  describe('the fallback chain (AC-1)', () => {
    it('uses the second provider when the first answers 500, and says so', async () => {
      const member = await createMember();
      const first = await member.add('p1');
      const second = await member.add('p2');
      replies.set('p1', fails(500));

      const parse = await member.parse('grab 52k');

      expect(calledNames()).toEqual(['p1', 'p2']);
      expect(parse.provider).toEqual({ id: second.id, name: 'p2' });
      // As sent, so that nothing else can be in it.
      expect(parse.attempts).toEqual([
        { id: first.id, name: 'p1', outcome: 'http_error', httpStatus: 500 },
        { id: second.id, name: 'p2', outcome: 'success', httpStatus: 200 },
      ]);
      expect(parse.items).toEqual([
        {
          text: 'grab 52k',
          parsed: expect.objectContaining({ merchant: 'read by p2' }),
        },
      ]);
      expect(await member.record(parse.id)).toMatchObject({
        providerId: second.id,
        firstProviderFailed: true,
      });
      expect(lastCalls(await member.profiles())).toEqual([
        ['http_error', 500],
        ['success', 200],
      ]);
    });

    it('uses the rule engine when both providers exceed their timeouts', async () => {
      const member = await createMember();
      const first = await member.add('p1', { timeoutMs: 1000 });
      const second = await member.add('p2', { timeoutMs: 1000 });
      replies.set('p1', silent);
      replies.set('p2', silent);

      const parse = await member.parse('grab 52k');

      expect(calledNames()).toEqual(['p1', 'p2']);
      expect(parse.provider).toBeNull();
      expect(parse.attempts).toEqual(
        [first, second].map(({ id, name }) => ({
          id,
          name,
          outcome: 'timeout',
          httpStatus: null,
        })),
      );
      expect(parse.items[0]!.parsed).toMatchObject({
        merchant: 'grab',
        amount: '52000',
        categoryId: null,
        confidence: 0,
      });
      const record = await member.record(parse.id);
      expect(record).toMatchObject({
        providerId: null,
        firstProviderFailed: true,
      });
      // The wait is part of the time of the parse.
      expect(record.latencyMs).toBeGreaterThanOrEqual(1900);
      expect(lastCalls(await member.profiles())).toEqual([
        ['timeout', null],
        ['timeout', null],
      ]);
    });

    it('says that the first provider did not fail when it answered', async () => {
      const member = await createMember();
      const first = await member.add('p1');
      await member.add('p2');

      const parse = await member.parse('grab 52k');

      expect(calledNames()).toEqual(['p1']);
      expect(await member.record(parse.id)).toMatchObject({
        providerId: first.id,
        firstProviderFailed: false,
      });
    });

    it('skips a disabled provider', async () => {
      const member = await createMember();
      await member.add('p1', { enabled: false });
      await member.add('p2');

      const parse = await member.parse('grab 52k');

      expect(calledNames()).toEqual(['p2']);
      expect(parse.provider).toMatchObject({ name: 'p2' });
      expect(parse.attempts.map(({ name }) => name)).toEqual(['p2']);
      expect((await member.record(parse.id)).firstProviderFailed).toBe(false);
      expect(lastCalls(await member.profiles())[0]).toBeNull();
    });

    it('moves on from a refused connection', async () => {
      const member = await createMember();
      await member.add('gone', { baseUrl: `${closedOrigin}/gone` });
      await member.add('p2');

      const parse = await member.parse('grab 52k');

      expect(parse.provider).toMatchObject({ name: 'p2' });
      expect(parse.attempts).toMatchObject([
        { name: 'gone', outcome: 'network_error', httpStatus: null },
        { name: 'p2', outcome: 'success' },
      ]);
      expect(lastCalls(await member.profiles())[0]).toEqual([
        'network_error',
        null,
      ]);
    });

    it('moves on from an answer with another number of items', async () => {
      const member = await createMember();
      await member.add('p1');
      await member.add('p2');
      replies.set('p1', (res) => completion(res, []));

      const parse = await member.parse('grab 52k');

      expect(parse.provider).toMatchObject({ name: 'p2' });
      expect(lastCalls(await member.profiles())[0]).toEqual([
        'schema_mismatch',
        200,
      ]);
    });

    it.each<[string, Record<string, unknown>]>([
      ['a NUL in a title', { merchant: 'a\u0000b' }],
      [
        'half a surrogate pair in a choice',
        {
          question: {
            text: 'Khoản nào?',
            options: [
              { label: 'a\ud800', values: {} },
              { label: 'b', values: {} },
            ],
          },
        },
      ],
    ])('moves on from %s, which no record can hold', async (_case, changes) => {
      const member = await createMember();
      await member.add('p1');
      await member.add('p2');
      replies.set(
        'p1',
        reads('p1', () => changes),
      );

      const parse = await member.parse('grab 52k');

      expect(parse.provider).toMatchObject({ name: 'p2' });
      expect(lastCalls(await member.profiles())[0]).toEqual([
        'schema_mismatch',
        200,
      ]);
    });
  });

  describe('what is sent, and when (AC-3)', () => {
    it('asks and prompts in the language of the account (ADR-091)', async () => {
      const read = async (language: 'vi' | 'en') => {
        const member = await createMember();
        await db
          .update(users)
          .set({ language })
          .where(eq(users.id, member.userId));
        // The rule engine alone asks about the split.
        const ruled = await member.parse('pizza 400k split 4');
        await member.add('p1');
        requests.length = 0;
        await member.parse('grab 52k');
        const sent = JSON.parse(requests[0]!.body) as {
          messages: { content: string }[];
        };
        return {
          question: ruled.items[0]!.parsed.question?.text,
          system: sent.messages[0]!.content,
          keys: Object.keys(sentContext(requests[0]!.body)),
        };
      };

      const english = await read('en');
      const vietnamese = await read('vi');

      expect(english.question).toBe('What does “split 4” mean?');
      expect(english.system).toContain('a short question in English');
      expect(vietnamese.question).toBe('“split 4” nghĩa là gì?');
      expect(vietnamese.system).toContain('a short question in Vietnamese');
      expect(english.keys).toEqual(['today', 'wallets', 'categories', 'items']);
      expect(vietnamese.keys).toEqual(english.keys);
    });

    it('sends only the items that are not certain, with the data of section 4', async () => {
      const member = await createMember();
      // Teaches "cf", which makes it certain, before there is a provider.
      const taught = await member.parse('cf 35k');
      await member
        .save(taught, { categoryId: member.otherCategoryId })
        .expect(201);
      const profile = await member.add('p1');

      const parse = await member.parse('cf 20k, grab 52k, phở 45k, cf 25k');

      expect(requests).toHaveLength(1);
      const context = sentContext(requests[0]!.body);
      expect(Object.keys(context)).toEqual([
        'today',
        'wallets',
        'categories',
        'items',
        'examples',
      ]);
      expect(context.items).toEqual(['grab 52k', 'phở 45k']);
      for (const wallet of context.wallets) {
        expect(Object.keys(wallet)).toEqual(['id', 'name']);
      }
      for (const category of context.categories) {
        expect(Object.keys(category)).toEqual(['id', 'name', 'kind']);
      }
      expect(requests[0]!.body).not.toContain('cf 20k');
      expect(requests[0]!.body).not.toContain(member.email);
      expect(requests[0]!.body).not.toContain(member.keys[0]);
      expect(requests[0]!.headers).toContain(member.keys[0]);

      // Merged back in the order of the sentence.
      expect(parse.items.map(({ parsed }) => parsed.merchant)).toEqual([
        'cf',
        'read by p1',
        'read by p1',
        'cf',
      ]);
      expect(parse.items.map(({ parsed }) => parsed.confidence)).toEqual([
        1, 0.8, 0.8, 1,
      ]);
      expect(parse.provider).toEqual({ id: profile.id, name: 'p1' });
    });

    it('sends nothing when every item is certain', async () => {
      const member = await createMember();
      const taught = await member.parse('cf 35k');
      await member
        .save(taught, { categoryId: member.otherCategoryId })
        .expect(201);
      await member.add('p1');

      const parse = await member.parse('cf 20k');

      expect(requests).toEqual([]);
      expect(parse.provider).toBeNull();
      expect(parse.attempts).toEqual([]);
      expect(await member.record(parse.id)).toMatchObject({
        providerId: null,
        firstProviderFailed: null,
      });
      expect(lastCalls(await member.profiles())).toEqual([null]);
    });

    it('sends nothing without a usable master key', async () => {
      const member = await createMember();
      await member.add('p1');
      const other = await startApp('');
      const agent = request.agent(other.getHttpServer());
      await agent
        .post('/api/auth/sign-in/email')
        .set('x-forwarded-for', uniqueIp())
        .send({ email: member.email, password: PASSWORD })
        .expect(200);

      const res = await agent
        .post(`${member.base}/quick-add/parses`)
        .send({ text: 'grab 52k' })
        .expect(201);

      expect(requests).toEqual([]);
      expect(res.body).toMatchObject({ provider: null, attempts: [] });
      expect(
        (await member.record(res.body.id as string)).firstProviderFailed,
      ).toBeNull();
    });

    it('sends the 10 newest corrections of the workspace, newest first', async () => {
      const [member, stranger] = [await createMember(), await createMember()];
      const correct = async (who: typeof member, count: number) => {
        const parse = await who.parse('ví dụ 1k');
        await db.insert(correctionExamples).values(
          Array.from({ length: count }, (_none, index) => ({
            workspaceId: who.workspaceId,
            createdBy: who.userId,
            aiParseId: parse.id,
            itemText: `${who.workspaceId} số ${index}`,
            corrected: {
              kind: 'expense' as const,
              amount: String(1000 + index),
              title: `số ${index}`,
              categoryId: who.otherCategoryId,
              walletId: who.cashId,
              occurredAt: '2026-11-01',
              split: null,
            },
            createdAt: new Date(Date.UTC(2026, 10, 1, 0, index)),
          })),
        );
      };
      await correct(member, 12);
      // Newer than all of them, in another workspace.
      await correct(stranger, 13);
      await member.add('p1');

      await member.parse('grab 52k');

      const { examples } = sentContext(requests[0]!.body);
      expect(examples!.map(({ text }) => text)).toEqual(
        [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map(
          (index) => `${member.workspaceId} số ${index}`,
        ),
      );
      expect(examples![0]!.corrected).toEqual({
        kind: 'expense',
        amount: '1011',
        merchant: 'số 11',
        categoryId: member.otherCategoryId,
        walletId: member.cashId,
        occurredAt: '2026-11-01',
        split: null,
      });
      expect(requests[0]!.body).not.toContain(stranger.workspaceId);
    });
  });

  describe('keys and logs (AC-2, AC-5)', () => {
    /** Runs `work`, and gives what was logged and written meanwhile. */
    async function recording(work: () => Promise<void>) {
      const from = logged.length;
      const written: string[] = [];
      for (const stream of [process.stdout, process.stderr]) {
        const write = stream.write.bind(stream);
        vi.spyOn(stream, 'write').mockImplementation(((
          ...args: Parameters<typeof stream.write>
        ) => {
          written.push(String(args[0]));
          return write(...args);
        }) as typeof stream.write);
      }
      for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
        vi.spyOn(console, method).mockImplementation((...args) => {
          written.push(format(...args));
        });
      }
      await work();
      vi.restoreAllMocks();
      return [...logged.slice(from), ...written].join('\n');
    }

    it.each([
      ['the next provider', ['p1', 'p2'], 'p2'],
      ['the rule engine', ['p1'], null],
    ])(
      'uses %s when an answer holds the key, which then is nowhere',
      async (_what, names, used) => {
        const member = await createMember();
        for (const name of names) await member.add(name);
        const key = member.keys[0]!;
        replies.set(
          'p1',
          reads('p1', () => ({ merchant: `echo ${key}` })),
        );
        let answers = '';

        const output = await recording(async () => {
          const parse = await member.parse('bí mật 52k');
          expect(parse.provider?.name ?? null).toBe(used);
          const saved = await member
            .save(parse, { categoryId: member.otherCategoryId })
            .expect(201);
          answers = JSON.stringify([parse, saved.body]);
          answers += JSON.stringify([
            await member.record(parse.id),
            await member.examples(),
            await member.profiles(),
          ]);
        });

        expect(await member.examples()).toHaveLength(1);
        expect(answers).toContain('schema_mismatch');
        expect(answers).not.toContain(key);
        for (const secret of [
          ...member.keys,
          MARKER,
          'bí mật',
          '52000',
          'JSON Schema',
          'read by',
        ]) {
          expect(output).not.toContain(secret);
        }
      },
    );

    it('logs nothing of a parse whose providers all fail', async () => {
      const member = await createMember();
      await member.add('p1');
      await member.add('p2', { timeoutMs: 1000 });
      replies.set('p1', fails(401));
      replies.set('p2', silent);

      const output = await recording(async () => {
        await member.parse('bí mật 52k');
      });

      for (const secret of [...member.keys, MARKER, 'bí mật', '52000']) {
        expect(output).not.toContain(secret);
      }
    });
  });

  describe('the record, while and after a provider is called (AC-5)', () => {
    it('holds no transaction open while a provider is called', async () => {
      const member = await createMember();
      await member.add('p1');
      const wait = held('p1');
      replies.set('p1', wait.reply);

      const pending = member.requestParse('grab 52k').then((res) => res);
      await wait.waiting;
      // A transaction around the call would sit idle for as long as this.
      await new Promise((done) => setTimeout(done, 500));
      const open = await db.execute(
        sql`select count(*)::int as count from pg_stat_activity
            where datname = current_database()
              and state like 'idle in transaction%'
              and state_change < now() - interval '300 milliseconds'`,
      );
      wait.release();

      expect(open.rows[0]).toEqual({ count: 0 });
      expect((await pending).status).toBe(201);
    });

    it('keeps the parse when its provider is deleted during the call', async () => {
      const member = await createMember();
      const profile = await member.add('p1');
      const wait = held('p1');
      replies.set('p1', wait.reply);

      const pending = member.requestParse('grab 52k').then((res) => res);
      await wait.waiting;
      await member.agent
        .delete(`${member.base}/ai-providers/${profile.id}`)
        .expect(204);
      wait.release();
      const res = await pending;

      expect(res.status).toBe(201);
      // Its result was used, so it is named all the same.
      expect(res.body.provider).toEqual({ id: profile.id, name: 'p1' });
      expect(await member.record(res.body.id as string)).toMatchObject({
        providerId: null,
        firstProviderFailed: false,
      });
    });

    it('lets go of a provider that is deleted later, and still saves', async () => {
      const member = await createMember();
      const profile = await member.add('p1');
      const parse = await member.parse('grab 52k');
      expect((await member.record(parse.id)).providerId).toBe(profile.id);

      await member.agent
        .delete(`${member.base}/ai-providers/${profile.id}`)
        .expect(204);

      expect(await member.record(parse.id)).toMatchObject({
        providerId: null,
        firstProviderFailed: false,
        workspaceId: member.workspaceId,
      });
      await member.save(parse).expect(201);
    });
  });

  describe('learning from a provider result (AC-6)', () => {
    it('keeps the words of the rule engine for the rule and the text for the example', async () => {
      const member = await createMember();
      await member.add('p1');
      const parse = await member.parse('grab 52k');

      await member
        .save(parse, { categoryId: member.otherCategoryId })
        .expect(201);

      expect(
        await db
          .select({
            pattern: merchantRules.pattern,
            title: merchantRules.title,
          })
          .from(merchantRules)
          .where(eq(merchantRules.workspaceId, member.workspaceId)),
        // The title that the provider gave and the user saved (ADR-085).
      ).toEqual([{ pattern: 'grab', title: 'read by p1' }]);
      expect(await member.examples()).toMatchObject([
        {
          itemText: 'grab 52k',
          corrected: { categoryId: member.otherCategoryId },
        },
      ]);

      // So the next one is certain, with that title, and no provider is needed.
      requests.length = 0;
      const next = await member.parse('grab 30k');
      expect(requests).toEqual([]);
      expect(next.provider).toBeNull();
      expect(next.items[0]!.parsed).toMatchObject({
        merchant: 'read by p1',
        categoryId: member.otherCategoryId,
        confidence: 1,
      });
    });
  });

  describe('the wallet of a provider result (ADR-026)', () => {
    /** A member with a second wallet, newer than the cash one. */
    async function withTwoWallets(answered: string | null | 'momo') {
      const member = await createMember();
      const res = await member.agent
        .post(`${member.base}/wallets`)
        .send({ type: 'ewallet', name: 'MoMo', openingBalance: '0' })
        .expect(201);
      const momoId = res.body.id as string;
      const walletId = answered === 'momo' ? momoId : answered;
      await member.add('p1');
      replies.set(
        'p1',
        reads('p1', () => ({ walletId })),
      );
      return { member, momoId };
    }

    /** The wallet in the answer to the browser, and in the record. */
    async function walletsOf(
      member: Awaited<ReturnType<typeof createMember>>,
      parse: QuickAddParseWire,
    ) {
      const record = await member.record(parse.id);
      return [
        parse.items[0]!.parsed.walletId,
        record.result[0]!.parsed.walletId,
      ];
    }

    it.each([
      ['grab 52k', 'cash'],
      ['grab 52k momo', 'momo'],
      ['grab 52k momo tiền mặt', null],
    ])(
      'takes the rule engine’s when the provider leaves it empty: %s',
      async (text, expected) => {
        const { member, momoId } = await withTwoWallets(null);

        const parse = await member.parse(text);

        const walletId =
          expected && { cash: member.cashId, momo: momoId }[expected];
        expect(parse.provider).not.toBeNull();
        expect(await walletsOf(member, parse)).toEqual([walletId, walletId]);
      },
    );

    it('takes the wallet that a learned rule has for the words', async () => {
      const { member, momoId } = await withTwoWallets(null);
      await db.insert(merchantRules).values({
        workspaceId: member.workspaceId,
        createdBy: member.userId,
        pattern: 'grab',
        categoryId: member.otherCategoryId,
        walletId: momoId,
      });

      // Without an amount, so not certain: the provider is asked.
      const parse = await member.parse('grab');

      expect(requests).toHaveLength(1);
      expect(await walletsOf(member, parse)).toEqual([momoId, momoId]);
    });

    it('keeps the wallet that the provider chose', async () => {
      const { member, momoId } = await withTwoWallets('momo');

      const parse = await member.parse('grab 52k');

      expect(await walletsOf(member, parse)).toEqual([momoId, momoId]);
    });

    it('counts a filled wallet saved as it is as no correction', async () => {
      const { member } = await withTwoWallets(null);
      const parse = await member.parse('grab 52k');

      // Named, because the helper would fill an empty one by itself.
      await member.save(parse, { walletId: member.cashId }).expect(201);

      expect((await member.record(parse.id)).correctFirstTry).toBe(true);
      expect(await member.examples()).toEqual([]);
      expect(
        await db
          .select()
          .from(merchantRules)
          .where(eq(merchantRules.workspaceId, member.workspaceId)),
      ).toEqual([]);
    });
  });
});
