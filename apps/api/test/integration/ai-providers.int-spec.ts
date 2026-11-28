import { randomUUID } from 'node:crypto';
import { format } from 'node:util';
import {
  aiProviderSchema,
  aiProvidersSchema,
  apiErrorSchema,
  type AiProvider,
} from '@fintrack/shared';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import pg from 'pg';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  inject,
  it,
  vi,
} from 'vitest';
import { aiProviders } from '../../src/ai/ai.schema.js';
import {
  decryptProviderKey,
  encryptProviderKey,
} from '../../src/ai/provider-key.js';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

const MASTER_KEY = 'a1'.repeat(32);
const OTHER_MASTER_KEY = 'b2'.repeat(32);
const LOCAL_ORIGIN = 'http://127.0.0.1:11434';
const PASSWORD = 'Password123!';

type Agent = ReturnType<typeof request.agent>;

/** A key that no other text holds, so that a leak can be looked for. */
const newKey = () => `sk-secret-${randomUUID()}`;

const profile = (changes: Record<string, unknown> = {}) => ({
  protocol: 'openai',
  name: 'OpenAI',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-test',
  apiKey: newKey(),
  ...changes,
});

/** A change sends every field, and may leave the key out. */
const change = (stored: AiProvider, changes: Record<string, unknown> = {}) => ({
  protocol: stored.protocol,
  name: stored.name,
  baseUrl: stored.baseUrl,
  model: stored.model,
  temperature: stored.temperature,
  timeoutMs: stored.timeoutMs,
  enabled: stored.enabled,
  ...changes,
});

describe('AI provider profiles', () => {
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
  const uniqueIp = createIpAllocator('198.18.0', 10);
  const apps: INestApplication[] = [];
  let app: INestApplication;
  let db: Db;

  async function startApp(env: Record<string, string | undefined> = {}) {
    const values = {
      AI_MASTER_KEY: MASTER_KEY,
      AI_ALLOWED_ORIGINS: LOCAL_ORIGIN,
      ...env,
    };
    for (const [name, value] of Object.entries(values)) {
      vi.stubEnv(name, value);
    }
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
    app = await startApp();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await Promise.all(apps.map((started) => started.close()));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createMember() {
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name: 'Providers',
      ip: uniqueIp(),
    });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    return { agent, email: user.email, workspaceId, base };
  }
  type Member = Awaited<ReturnType<typeof createMember>>;

  /** The same member, signed in to another app. */
  async function signInTo(other: INestApplication, member: Member) {
    const agent = request.agent(other.getHttpServer());
    await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ email: member.email, password: PASSWORD })
      .expect(200);
    return { ...member, agent };
  }

  const url = (member: { base: string }, path = '') =>
    `${member.base}/ai-providers${path}`;

  async function add(
    member: { agent: Agent; base: string },
    changes: Record<string, unknown> = {},
  ) {
    const res = await member.agent
      .post(url(member))
      .send(profile(changes))
      .expect(201);
    // Strict, so that nothing else is in the answer.
    return aiProviderSchema.strict().parse(res.body);
  }

  async function list(member: { agent: Agent; base: string }) {
    const res = await member.agent.get(url(member)).expect(200);
    return aiProvidersSchema.strict().parse(res.body).providers;
  }

  const rowsOf = (workspaceId: string) =>
    db
      .select()
      .from(aiProviders)
      .where(eq(aiProviders.workspaceId, workspaceId))
      .orderBy(asc(aiProviders.priority), asc(aiProviders.createdAt));

  async function rowOf(id: string) {
    const [row] = await db
      .select()
      .from(aiProviders)
      .where(eq(aiProviders.id, id));
    return row!;
  }

  /** What the stored key reads as for the row as it is now. */
  const readKey = (
    row: Awaited<ReturnType<typeof rowOf>>,
    masterKey = MASTER_KEY,
  ) =>
    decryptProviderKey(Buffer.from(masterKey, 'hex'), row.apiKeyEnc, {
      workspaceId: row.workspaceId,
      providerId: row.id,
      protocol: row.protocol,
      baseUrl: row.baseUrl,
    });

  async function expectPlaces(workspaceId: string) {
    const places = (await rowsOf(workspaceId)).map((row) => row.priority);
    expect(places).toEqual(places.map((_place, index) => index + 1));
    expect(places.length).toBeLessThanOrEqual(5);
  }

  function expectError(
    res: request.Response,
    status: number,
    code: string,
    field?: string,
  ) {
    expect(res.status).toBe(status);
    const error = apiErrorSchema.strict().parse(res.body);
    expect(error.code).toBe(code);
    if (field !== undefined) {
      expect(error.details?.map((detail) => detail.path[0])).toEqual([field]);
    }
  }

  describe('profiles and their order (AC-1)', () => {
    it('creates, lists, changes, and deletes a profile', async () => {
      const member = await createMember();
      expect(await list(member)).toEqual([]);
      const apiKey = newKey();

      const created = await add(member, {
        apiKey,
        baseUrl: 'HTTPS://Api.OpenAI.com:443/v1/',
      });

      expect(created).toEqual({
        id: created.id,
        protocol: 'openai',
        name: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-test',
        keyLast4: apiKey.slice(-4),
        temperature: 0.2,
        timeoutMs: 15_000,
        priority: 1,
        enabled: true,
      });
      expect(await list(member)).toEqual([created]);

      const res = await member.agent
        .put(url(member, `/${created.id}`))
        .send(
          change(created, {
            name: '  Máy chủ chính ',
            temperature: 1,
            timeoutMs: 1000,
            enabled: false,
          }),
        )
        .expect(200);
      const changed = {
        ...created,
        name: 'Máy chủ chính',
        temperature: 1,
        timeoutMs: 1000,
        enabled: false,
      };
      expect(res.body).toEqual(changed);
      expect(await list(member)).toEqual([changed]);

      await member.agent.delete(url(member, `/${created.id}`)).expect(204);
      expect(await rowsOf(member.workspaceId)).toEqual([]);
      for (const path of [`/${created.id}`, `/${randomUUID()}`, '/not-an-id']) {
        expectError(
          await member.agent.delete(url(member, path)),
          404,
          'NOT_FOUND',
        );
        expectError(
          await member.agent.put(url(member, path)).send(change(created)),
          404,
          'NOT_FOUND',
        );
      }
    });

    it('turns no profile on again through a change that leaves it out', async () => {
      const member = await createMember();
      const created = await add(member, { enabled: false });

      // JSON leaves out a field that is undefined.
      const res = await member.agent
        .put(url(member, `/${created.id}`))
        .send(change(created, { enabled: undefined }));

      expectError(res, 400, 'VALIDATION_FAILED', 'enabled');
      expect(await list(member)).toEqual([created]);
    });

    it.each<[string, Record<string, unknown>, string]>([
      ['an unknown protocol', { protocol: 'ollama' }, 'protocol'],
      ['a blank name', { name: '   ' }, 'name'],
      ['a long name', { name: 'a'.repeat(61) }, 'name'],
      ['a name with a NUL', { name: 'a\u0000b' }, 'name'],
      ['half a surrogate pair', { name: 'a\ud800' }, 'name'],
      ['a model with a space', { model: 'gpt 4' }, 'model'],
      ['a long model', { model: 'm'.repeat(201) }, 'model'],
      ['no base URL', { baseUrl: '' }, 'baseUrl'],
      [
        'a long base URL',
        { baseUrl: `https://llm.example/${'a'.repeat(500)}` },
        'baseUrl',
      ],
      ['a temperature over 1', { temperature: 1.1 }, 'temperature'],
      ['a temperature as text', { temperature: '0.2' }, 'temperature'],
      ['a timeout under a second', { timeoutMs: 999 }, 'timeoutMs'],
      ['a timeout over 30 s', { timeoutMs: 30_001 }, 'timeoutMs'],
      ['a timeout with a fraction', { timeoutMs: 1000.5 }, 'timeoutMs'],
      ['no key', { apiKey: undefined }, 'apiKey'],
    ])('refuses %s', async (_case, changes, field) => {
      const member = await createMember();

      const res = await member.agent.post(url(member)).send(profile(changes));

      expectError(res, 400, 'VALIDATION_FAILED', field);
      expect(await rowsOf(member.workspaceId)).toEqual([]);
    });

    it('keeps the places 1 to the number of profiles', async () => {
      const member = await createMember();
      const first = await add(member, { name: '1' });
      const second = await add(member, { name: '2' });
      const third = await add(member, { name: '3', enabled: false });
      expect([first, second, third].map((p) => p.priority)).toEqual([1, 2, 3]);

      await member.agent.delete(url(member, `/${second.id}`)).expect(204);
      expect((await list(member)).map((p) => [p.name, p.priority])).toEqual([
        ['1', 1],
        ['3', 2],
      ]);

      const fourth = await add(member, { name: '4' });
      expect(fourth.priority).toBe(3);
      const res = await member.agent
        .put(url(member, '/order'))
        .send({ ids: [fourth.id, third.id.toUpperCase(), first.id] })
        .expect(200);
      expect(
        aiProvidersSchema
          .parse(res.body)
          .providers.map((p) => [p.name, p.priority]),
      ).toEqual([
        ['4', 1],
        ['3', 2],
        ['1', 3],
      ]);
      expect((await list(member)).map((p) => p.name)).toEqual(['4', '3', '1']);
    });

    it('takes only every profile once as a new order', async () => {
      const member = await createMember();
      await member.agent
        .put(url(member, '/order'))
        .send({ ids: [] })
        .expect(200, { providers: [] });
      const first = await add(member);
      const second = await add(member);

      for (const ids of [
        [],
        [first.id],
        [first.id, first.id],
        [first.id, first.id.toUpperCase()],
        [first.id, second.id, first.id],
        [first.id, second.id, randomUUID()],
        [first.id, randomUUID()],
        [first.id, 'not-an-id'],
        Array.from({ length: 6 }, () => randomUUID()),
      ]) {
        const res = await member.agent.put(url(member, '/order')).send({ ids });
        expectError(res, 400, 'VALIDATION_FAILED', 'ids');
      }
      expect(await list(member)).toEqual([first, second]);
    });

    it.each([
      [4, 3],
      [0, 10],
    ])(
      'stops at 5 profiles when %i exist and %i creates come together',
      async (existing, together) => {
        const member = await createMember();
        for (let n = 0; n < existing; n += 1) await add(member);
        // The workspace id also in capitals, which the route accepts.
        const capitals = {
          base: `/api/workspaces/${member.workspaceId.toUpperCase()}`,
        };

        const answers = await Promise.all(
          Array.from({ length: together }, (_value, n) =>
            member.agent
              .post(url(n % 2 === 0 ? member : capitals))
              .send(profile()),
          ),
        );

        const statuses = answers.map((res) => res.status).sort();
        expect(statuses).toEqual([
          ...Array.from({ length: 5 - existing }, () => 201),
          ...Array.from({ length: together - (5 - existing) }, () => 409),
        ]);
        for (const res of answers.filter((r) => r.status === 409)) {
          expectError(res, 409, 'CONFLICT');
        }
        expect(await rowsOf(member.workspaceId)).toHaveLength(5);
        await expectPlaces(member.workspaceId);
      },
    );

    it('keeps the places while reorders, creates, and deletes race', async () => {
      const member = await createMember();
      await add(member);
      await add(member);
      await add(member);

      for (let round = 0; round < 8; round += 1) {
        const ids = (await list(member)).map((p) => p.id);
        const answers = await Promise.all([
          member.agent
            .put(url(member, '/order'))
            .send({ ids: [...ids].reverse() }),
          member.agent.delete(url(member, `/${ids[0]}`)),
          member.agent.post(url(member)).send(profile()),
        ]);

        const [reordered, deleted, created] = answers;
        // A list that is no longer the whole chain is refused.
        expect([200, 400]).toContain(reordered!.status);
        expect(deleted!.status).toBe(204);
        expect(created!.status).toBe(201);
        await expectPlaces(member.workspaceId);
      }
    });
  });

  describe('keys stay secret (AC-2)', () => {
    /** Runs `work`, and gives what was logged, written, and sent to pg. */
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
      const query = vi.spyOn(pg.Client.prototype, 'query');
      await work();
      const queries = JSON.stringify(query.mock.calls);
      vi.restoreAllMocks();
      return {
        output: [...logged.slice(from), ...written].join('\n'),
        queries,
      };
    }

    const answered = (res: request.Response) =>
      `${res.text}\n${JSON.stringify(res.headers)}`;

    it('in every answer, log line, and query of the profile routes', async () => {
      const member = await createMember();
      const [first, second] = [newKey(), newKey()];
      const answers: string[] = [];

      const { output, queries } = await recording(async () => {
        const created = await member.agent
          .post(url(member))
          .send(profile({ apiKey: first }))
          .expect(201);
        const stored = aiProviderSchema.parse(created.body);
        const changed = await member.agent
          .put(url(member, `/${stored.id}`))
          .send(change(stored, { apiKey: second, protocol: 'gemini' }))
          .expect(200);
        const listed = await member.agent.get(url(member)).expect(200);
        const reordered = await member.agent
          .put(url(member, '/order'))
          .send({ ids: [stored.id] })
          .expect(200);
        const removed = await member.agent
          .delete(url(member, `/${stored.id}`))
          .expect(204);
        answers.push(
          ...[created, changed, listed, reordered, removed].map(answered),
        );
      });

      // The recording works: it saw the queries that write the profile.
      expect(queries).toContain('ai_providers');
      for (const key of [first, second]) {
        expect(queries).not.toContain(key);
        expect(output).not.toContain(key);
        for (const answer of answers) expect(answer).not.toContain(key);
      }
    });

    const secret = 'sk-secret-0123456789';

    it.each<[string, string]>([
      ['shorter than 12 characters', 'sk-secret-1'],
      ['longer than 512 characters', `sk-secret-${'k'.repeat(503)}`],
      ['with a space', `${secret} tail`],
      ['with a line break', `${secret}\r\nX-Injected: 1`],
      ['with a tab', `${secret}\ttail`],
      ['with a control character', `${secret}\u0007`],
      ['beyond ASCII', `${secret}-khóa`],
    ])('refuses a key %s without repeating it', async (_case, apiKey) => {
      const member = await createMember();
      const created = await add(member);
      const before = await rowOf(created.id);
      const answers: request.Response[] = [];

      const { output, queries } = await recording(async () => {
        answers.push(
          await member.agent.post(url(member)).send(profile({ apiKey })),
          await member.agent
            .put(url(member, `/${created.id}`))
            .send(change(created, { apiKey })),
        );
      });

      for (const res of answers) {
        expectError(res, 400, 'VALIDATION_FAILED', 'apiKey');
        expect(answered(res)).not.toContain('sk-secret');
      }
      expect(output).not.toContain('sk-secret');
      expect(queries).not.toContain('sk-secret');
      expect(await rowsOf(member.workspaceId)).toEqual([before]);
    });

    it('trims a key, and takes its last 4 characters from the rest', async () => {
      const member = await createMember();
      const apiKey = newKey();

      const created = await add(member, { apiKey: `  ${apiKey}\n` });

      expect(created.keyLast4).toBe(apiKey.slice(-4));
      expect(readKey(await rowOf(created.id))).toBe(apiKey);
    });

    it.each<[string, (key: string) => string]>([
      [
        'of the wrong type',
        (key) => JSON.stringify(profile({ apiKey: [key] })),
      ],
      [
        'in a field that does not exist',
        (key) => JSON.stringify(profile({ secretKey: key })),
      ],
      [
        'as the name of a field',
        (key) => JSON.stringify(profile({ [key]: true })),
      ],
      [
        'in the protocol field',
        (key) => JSON.stringify(profile({ protocol: key })),
      ],
      ['in a body that is not JSON', (key) => `{"apiKey":"${key}", not json`],
      ['as a bare body', (key) => key],
      [
        'in a body over the size limit',
        (key) => JSON.stringify(profile({ apiKey: key.repeat(5000) })),
      ],
    ])('does not repeat a key sent %s', async (_case, body) => {
      const member = await createMember();
      const key = newKey();
      let res!: request.Response;

      const { output, queries } = await recording(async () => {
        res = await member.agent
          .post(url(member))
          .set('content-type', 'application/json')
          .send(body(key));
      });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(answered(res)).not.toContain(key);
      expect(output).not.toContain(key);
      expect(queries).not.toContain(key);
      expect(await rowsOf(member.workspaceId)).toEqual([]);
    });

    it('keeps it out of the log of a failed query, which quotes its values', async () => {
      const member = await createMember();
      const key = newKey();
      const from = logged.length;
      const original = pg.Client.prototype.query as (
        ...args: unknown[]
      ) => unknown;
      let quoted = '';
      vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
        this: pg.Client,
        ...args: unknown[]
      ) {
        const sent = JSON.stringify(args);
        if (sent.includes('insert into \\"ai_providers\\"')) {
          quoted = sent;
          return Promise.reject(new Error(`Failed query with ${sent}`));
        }
        return original.apply(this, args);
      } as never);

      const res = await member.agent
        .post(url(member))
        .send(profile({ apiKey: key }));

      expectError(res, 500, 'INTERNAL_ERROR');
      expect(quoted).toContain('ai_providers');
      expect(quoted).not.toContain(key);
      expect(logged.slice(from).join('\n')).not.toContain(key);
      expect(logged.slice(from).join('\n')).not.toContain('Failed query with');
      expect(answered(res)).not.toContain(key);
    });
  });

  describe('base URL and the key it was saved with (AC-4)', () => {
    it.each([
      'http://api.openai.com/v1',
      'https://127.0.0.1/v1',
      'https://0x7f000001/v1',
      'https://[::ffff:127.0.0.1]/v1',
      'https://user:hunter2@llm.example/v1',
      'https://llm.example/v1?',
      'https://llm.example/v1#',
      'http://127.0.0.1:11435/v1',
    ])('refuses %s on a create and a change', async (baseUrl) => {
      const member = await createMember();
      const created = await add(member);

      for (const res of [
        await member.agent.post(url(member)).send(profile({ baseUrl })),
        await member.agent
          .put(url(member, `/${created.id}`))
          .send(change(created, { baseUrl, apiKey: newKey() })),
      ]) {
        expectError(res, 400, 'VALIDATION_FAILED', 'baseUrl');
        expect(res.text).not.toContain('hunter2');
      }
      expect(await list(member)).toEqual([created]);
    });

    it('saves an origin that the operator lists', async () => {
      const member = await createMember();

      const created = await add(member, { baseUrl: `${LOCAL_ORIGIN}/v1/` });

      expect(created.baseUrl).toBe(`${LOCAL_ORIGIN}/v1`);
    });

    it.each<[string, Record<string, unknown>]>([
      ['nothing about the address', {}],
      [
        'the same address written another way',
        {
          baseUrl: 'HTTPS://API.OpenAI.com:443/v1/',
        },
      ],
      ['a blank key', { apiKey: '' }],
      ['a key of spaces', { apiKey: '   ' }],
    ])(
      'keeps the stored key through a change of %s',
      async (_case, changes) => {
        const member = await createMember();
        const apiKey = newKey();
        const created = await add(member, { apiKey });
        const before = await rowOf(created.id);

        const res = await member.agent
          .put(url(member, `/${created.id}`))
          .send(change(created, { name: 'Tên mới', ...changes }))
          .expect(200);

        expect(res.body).toEqual({ ...created, name: 'Tên mới' });
        const after = await rowOf(created.id);
        expect(after.apiKeyEnc).toBe(before.apiKeyEnc);
        expect(readKey(after)).toBe(apiKey);
      },
    );

    it.each<[string, Record<string, unknown>]>([
      ['the protocol', { protocol: 'anthropic' }],
      ['the host', { baseUrl: 'https://api.deepseek.com/v1' }],
      ['the port', { baseUrl: 'https://api.openai.com:8443/v1' }],
      ['the case of the path', { baseUrl: 'https://api.openai.com/V1' }],
      ['the path', { baseUrl: 'https://api.openai.com' }],
    ])('asks for the key again to change %s', async (_case, changes) => {
      const member = await createMember();
      const created = await add(member);
      const before = await rowOf(created.id);

      for (const apiKey of [undefined, '', '  ']) {
        const res = await member.agent
          .put(url(member, `/${created.id}`))
          .send(change(created, { ...changes, apiKey }));
        expectError(res, 400, 'VALIDATION_FAILED', 'apiKey');
      }
      expect(await rowOf(created.id)).toEqual(before);

      const replacement = newKey();
      const res = await member.agent
        .put(url(member, `/${created.id}`))
        .send(change(created, { ...changes, apiKey: replacement }))
        .expect(200);
      expect(res.body).toEqual({
        ...created,
        ...changes,
        keyLast4: replacement.slice(-4),
      });
      expect(readKey(await rowOf(created.id))).toBe(replacement);
    });

    it('takes no null as a key', async () => {
      const member = await createMember();
      const created = await add(member);

      const res = await member.agent
        .put(url(member, `/${created.id}`))
        .send(change(created, { apiKey: null }));

      expectError(res, 400, 'VALIDATION_FAILED', 'apiKey');
    });
  });

  describe('the stored key (AC-5)', () => {
    it('is encrypted, and can be read only for its own row', async () => {
      const member = await createMember();
      const apiKey = newKey();
      const first = await add(member, { apiKey });
      const second = await add(member, { apiKey });
      const row = await rowOf(first.id);

      expect(JSON.stringify(await rowsOf(member.workspaceId))).not.toContain(
        apiKey,
      );
      expect(row.keyLast4).toBe(apiKey.slice(-4));
      expect(row.keyVersion).toBe(1);
      expect(row.apiKeyEnc).not.toBe((await rowOf(second.id)).apiKeyEnc);
      expect(readKey(row)).toBe(apiKey);
      expect(readKey(row, OTHER_MASTER_KEY)).toBeNull();

      await db
        .update(aiProviders)
        .set({ apiKeyEnc: row.apiKeyEnc })
        .where(eq(aiProviders.id, second.id));
      expect(readKey(await rowOf(second.id))).toBeNull();
      await db
        .update(aiProviders)
        .set({ baseUrl: 'https://evil.example/v1' })
        .where(eq(aiProviders.id, first.id));
      expect(readKey(await rowOf(first.id))).toBeNull();
    });

    it('stays readable when a change without a key meets one that moves it', async () => {
      const member = await createMember();
      const created = await add(member);
      const row = await rowOf(created.id);
      const moved = { baseUrl: 'https://api.deepseek.com', apiKey: newKey() };
      // Another change that moves the profile holds the row, and has not
      // committed yet.
      const holder = new pg.Client({
        connectionString: inject('testDatabaseUrl'),
      });
      const watcher = new pg.Client({
        connectionString: inject('testDatabaseUrl'),
      });
      await Promise.all([holder.connect(), watcher.connect()]);
      try {
        await holder.query('begin');
        await holder.query(
          'update ai_providers set base_url = $1, api_key_enc = $2 where id = $3',
          [
            moved.baseUrl,
            encryptProviderKey(Buffer.from(MASTER_KEY, 'hex'), moved.apiKey, {
              workspaceId: row.workspaceId,
              providerId: row.id,
              protocol: row.protocol,
              baseUrl: moved.baseUrl,
            }),
            row.id,
          ],
        );
        const late = member.agent
          .put(url(member, `/${created.id}`))
          .send(change(created, { name: 'Muộn' }))
          .then((res) => res);
        await vi.waitFor(async () => {
          const waiting = await watcher.query(
            `select 1 from pg_stat_activity
             where datname = current_database() and wait_event_type = 'Lock'`,
          );
          expect(waiting.rowCount).toBeGreaterThan(0);
        });
        await holder.query('commit');

        // It reads the row as moved, so it would need the key.
        expectError(await late, 400, 'VALIDATION_FAILED', 'apiKey');
      } finally {
        await Promise.all([holder.end(), watcher.end()]);
      }
      expect(readKey(await rowOf(created.id))).toBe(moved.apiKey);
    });
  });

  describe('without a usable master key (AC-6)', () => {
    it.each<[string, string | undefined]>([
      ['no master key', undefined],
      ['an empty master key', ''],
      ['a short master key', 'abc123'],
      ['a master key that is not hex', 'z'.repeat(64)],
    ])('with %s, starts and stores no key', async (_case, value) => {
      const member = await createMember();
      const first = await add(member);
      const second = await add(member);
      const before = await rowsOf(member.workspaceId);
      const from = logged.length;

      const off = await startApp({ AI_MASTER_KEY: value });
      const there = await signInTo(off, member);

      const warnings = logged
        .slice(from)
        .filter((line) => line.includes('AI_MASTER_KEY'));
      expect(warnings).toHaveLength(1);
      if (value) expect(warnings[0]).not.toContain(value);
      await there.agent
        .post(`${there.base}/quick-add/parses`)
        .send({ text: 'cf 35k' })
        .expect(201);
      expectError(
        await there.agent.post(url(there)).send(profile()),
        409,
        'AI_KEYS_UNAVAILABLE',
      );
      expectError(
        await there.agent
          .put(url(there, `/${first.id}`))
          .send(change(first, { apiKey: newKey() })),
        409,
        'AI_KEYS_UNAVAILABLE',
      );
      expect(await rowsOf(member.workspaceId)).toEqual(before);
      // A refused field is still named before the missing master key.
      expectError(
        await there.agent
          .post(url(there))
          .send(profile({ apiKey: 'short-key' })),
        400,
        'VALIDATION_FAILED',
        'apiKey',
      );

      expect(await list(there)).toEqual([first, second]);
      await there.agent
        .put(url(there, `/${first.id}`))
        .send(change(first, { enabled: false }))
        .expect(200);
      await there.agent
        .put(url(there, '/order'))
        .send({ ids: [second.id, first.id] })
        .expect(200);
      await there.agent.delete(url(there, `/${second.id}`)).expect(204);
      expect(await list(there)).toEqual([{ ...first, enabled: false }]);
      expect((await rowOf(first.id)).apiKeyEnc).toBe(before[0]!.apiKeyEnc);
    });

    it('with another master key, stores new keys under it', async () => {
      const member = await createMember();
      const old = await add(member);
      const changed = await startApp({ AI_MASTER_KEY: OTHER_MASTER_KEY });
      const there = await signInTo(changed, member);
      const apiKey = newKey();

      await there.agent
        .put(url(there, `/${old.id}`))
        .send(change(old, { name: 'Vẫn sửa được' }))
        .expect(200);
      const created = await add(there, { apiKey });

      expect(readKey(await rowOf(created.id), OTHER_MASTER_KEY)).toBe(apiKey);
      // The old key waits for its master key: nothing here reads it.
      expect(readKey(await rowOf(old.id), OTHER_MASTER_KEY)).toBeNull();
      expect(readKey(await rowOf(old.id))).not.toBeNull();
    });
  });
});
