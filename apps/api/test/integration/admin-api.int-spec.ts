import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { adminUserListSchema, adminUserSchema } from '@fintrack/shared';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { auditLogs } from '../../src/audit/audit.schema.js';
import { sessions, users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { recurringMember } from './support/recurring.js';

// The admin routes (docs/specs/admin-portal.md, slice 2).
const ADMIN_ORIGIN = 'http://127.0.0.1:5174';
const PASSWORD = 'Password123!';
const ITEM_KEYS = [
  'createdAt',
  'disableReason',
  'disabled',
  'email',
  'emailVerified',
  'id',
  'lastActiveAt',
  'name',
  'role',
  'signInMethods',
  'workspaceCount',
];
const ACTIONS = [
  'disable',
  'enable',
  'sign-out-all',
  'grant-admin',
  'revoke-admin',
] as const;

type Agent = Awaited<ReturnType<typeof signUpAndSignIn>>['agent'];

describe('admin routes', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.6', 10);

  beforeAll(async () => {
    vi.stubEnv('ADMIN_ORIGIN', ADMIN_ORIGIN);
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const member = () =>
    signUpAndSignIn({ app, db, name: 'Thành viên', ip: uniqueIp() });

  async function admin() {
    const signedIn = await member();
    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, signedIn.user.id));
    return signedIn;
  }

  const read = (agent: Agent, path = '') =>
    agent.get(`/api/admin/users${path}`).set('sec-fetch-site', 'same-origin');

  const act = (
    agent: Agent,
    userId: string,
    action: (typeof ACTIONS)[number],
    body: object = {},
  ) =>
    agent
      .post(`/api/admin/users/${userId}/${action}`)
      .set('origin', ADMIN_ORIGIN)
      .set('sec-fetch-site', 'same-origin')
      .send(body);

  const signIn = (email: string) =>
    request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ email, password: PASSWORD });

  const rowOf = async (userId: string) =>
    (await db.select().from(users).where(eq(users.id, userId)))[0]!;

  const sessionsOf = (userId: string) =>
    db.select().from(sessions).where(eq(sessions.userId, userId));

  const auditOf = (userId: string) =>
    db.select().from(auditLogs).where(eq(auditLogs.targetUserId, userId));

  /** Everything an admin action could change about one account. */
  const stateOf = async (userId: string) => ({
    user: await rowOf(userId),
    sessions: (await sessionsOf(userId)).length,
    audit: (await auditOf(userId)).length,
  });

  it('refuses everyone but an enabled, verified admin, and changes nothing', async () => {
    const target = await member();
    const plain = await member();
    const disabled = await admin();
    await db
      .update(users)
      .set({ banned: true })
      .where(eq(users.id, disabled.user.id));
    const unverified = await admin();
    await db
      .update(users)
      .set({ emailVerified: false })
      .where(eq(users.id, unverified.user.id));
    const before = await stateOf(target.user.id);
    const anonymous = request.agent(app.getHttpServer());

    for (const [agent, status] of [
      [anonymous, 401],
      [plain.agent, 403],
      [disabled.agent, 403],
      [unverified.agent, 403],
    ] as const) {
      await read(agent).expect(status);
      await read(agent, `/${target.user.id}`).expect(status);
      for (const action of ACTIONS) {
        await act(agent, target.user.id, action).expect(status);
      }
    }

    expect(await stateOf(target.user.id)).toEqual(before);
  });

  it('takes a POST from the admin origin alone, and no request from another site', async () => {
    const boss = await admin();
    const target = await member();
    const path = `/api/admin/users/${target.user.id}/grant-admin`;
    const before = await stateOf(target.user.id);

    await boss.agent.post(path).send({}).expect(403);
    for (const origin of ['http://localhost:3000', 'http://localhost:5173']) {
      await boss.agent.post(path).set('origin', origin).send({}).expect(403);
    }
    for (const site of ['same-site', 'cross-site', 'none']) {
      await act(boss.agent, target.user.id, 'grant-admin')
        .set('sec-fetch-site', site)
        .expect(403);
      await read(boss.agent).set('sec-fetch-site', site).expect(403);
    }
    expect(await stateOf(target.user.id)).toEqual(before);

    // A browser that sends no fetch metadata is judged by its origin.
    await boss.agent.get('/api/admin/users').expect(200);
    await boss.agent
      .post(path)
      .set('origin', ADMIN_ORIGIN)
      .send({})
      .expect(200);
  });

  it('serves nothing while there is no admin origin', async () => {
    vi.stubEnv('ADMIN_ORIGIN', '');
    const off = await createApp(AppModule, { logger: false });
    await off.init();
    try {
      const boss = await signUpAndSignIn({
        app: off,
        db,
        name: 'Chủ',
        ip: uniqueIp(),
      });
      await db
        .update(users)
        .set({ role: 'admin' })
        .where(eq(users.id, boss.user.id));
      const before = await stateOf(boss.user.id);

      for (const [agent, status, code] of [
        [boss.agent, 404, 'NOT_FOUND'],
        [request.agent(off.getHttpServer()), 401, 'UNAUTHORIZED'],
      ] as const) {
        const answers = [
          await read(agent),
          await read(agent, `/${boss.user.id}`),
        ];
        for (const action of ACTIONS) {
          answers.push(await act(agent, boss.user.id, action));
        }
        for (const answer of answers) {
          expect(answer.status).toBe(status);
          expect(Object.keys(answer.body).sort()).toEqual(['code', 'message']);
          expect(answer.body.code).toBe(code);
        }
      }
      expect(await stateOf(boss.user.id)).toEqual(before);
    } finally {
      await off.close();
      vi.stubEnv('ADMIN_ORIGIN', ADMIN_ORIGIN);
    }
  });

  it('lists newest first in pages of 50, with the fields of the spec alone', async () => {
    const boss = await admin();
    const marker = `trang-${randomUUID()}`;
    // One statement gives them all one creation time: the id orders the tie.
    const made = await db
      .insert(users)
      .values(
        Array.from({ length: 52 }, (_, index) => ({
          name: `${marker} ${index}`,
          email: `${index}.${marker}@example.test`,
          emailVerified: index !== 0,
          role: index === 1 ? ('admin' as const) : ('user' as const),
          banned: index === 2,
          banReason: index === 2 ? 'spam' : null,
        })),
      )
      .returning({ id: users.id });
    try {
      const list = async (parameters: string) =>
        adminUserListSchema.parse(
          (await read(boss.agent, `?query=${marker}${parameters}`).expect(200))
            .body,
        );

      const first = await list('&filter=&cursor=');
      expect(first.users).toHaveLength(50);
      expect(first.nextCursor).toBe(first.users.at(-1)!.id);
      const second = await list(`&cursor=${first.nextCursor}`);
      expect(second.users).toHaveLength(2);
      expect(second.nextCursor).toBeNull();
      expect([...first.users, ...second.users].map((user) => user.id)).toEqual(
        made
          .map((user) => user.id)
          .sort()
          .reverse(),
      );

      const emails = async (filter: string) =>
        (await list(`&filter=${filter}`)).users.map((user) => user.email);
      expect(await emails('unverified')).toEqual([`0.${marker}@example.test`]);
      expect(await emails('admin')).toEqual([`1.${marker}@example.test`]);
      expect(await emails('disabled')).toEqual([`2.${marker}@example.test`]);

      const newest = await read(boss.agent).expect(200);
      expect(newest.body.users[0].email).toContain(marker);
      for (const user of newest.body.users as object[]) {
        expect(Object.keys(user).sort()).toEqual(ITEM_KEYS);
      }

      // The search takes a wildcard as a letter, and matches any case.
      const found = async (query: string) =>
        (
          await read(boss.agent, `?query=${encodeURIComponent(query)}`).expect(
            200,
          )
        ).body.users.length as number;
      expect(await found(`7.${marker.toUpperCase()}@`)).toBe(5);
      expect(await found(`%${marker}`)).toBe(0);
      expect(await found(`_.${marker}`)).toBe(0);
      expect((await list(`&cursor=${randomUUID()}`)).users).toEqual([]);
    } finally {
      await db.delete(users).where(
        inArray(
          users.id,
          made.map((user) => user.id),
        ),
      );
    }
  });

  it('reads one account, and answers 404 for no account', async () => {
    const boss = await admin();
    const target = await member();

    const response = await read(boss.agent, `/${target.user.id}`).expect(200);

    expect(Object.keys(response.body).sort()).toEqual(ITEM_KEYS);
    expect(adminUserSchema.parse(response.body)).toMatchObject({
      email: target.user.email,
      emailVerified: true,
      signInMethods: ['password'],
      workspaceCount: 1,
      role: 'user',
      disabled: false,
      disableReason: null,
    });
    expect(response.body.lastActiveAt).not.toBeNull();
    for (const id of [randomUUID(), 'khong-phai-id']) {
      await read(boss.agent, `/${id}`).expect(404);
      await act(boss.agent, id, 'disable').expect(404);
    }
  });

  it('disables an account everywhere and keeps its data, then lets it back', async () => {
    const boss = await admin();
    const target = await recurringMember(app, db, 'Bị khóa', uniqueIp());
    await target.agent
      .post(`${target.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '45000',
        walletId: target.walletId,
        categoryId: target.foodId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);
    const { email } = await rowOf(target.userId);
    await signIn(email).expect(200);
    const data = () =>
      db
        .select()
        .from(transactions)
        .where(eq(transactions.workspaceId, target.workspaceId));
    const before = await data();

    const disabled = await act(boss.agent, target.userId, 'disable', {
      reason: '  spam ',
    }).expect(200);

    expect(disabled.body).toMatchObject({
      disabled: true,
      disableReason: 'spam',
      lastActiveAt: null,
      workspaceCount: 1,
    });
    expect(await sessionsOf(target.userId)).toEqual([]);
    await target.agent.get('/api/workspaces').expect(401);
    const refused = await signIn(email).expect(403);
    expect(refused.body.code).toBe('BANNED_USER');
    expect(await data()).toEqual(before);

    const enabled = await act(boss.agent, target.userId, 'enable').expect(200);

    expect(enabled.body).toMatchObject({
      disabled: false,
      disableReason: null,
    });
    expect(await rowOf(target.userId)).toMatchObject({
      banned: false,
      banReason: null,
      banExpires: null,
    });
    await signIn(email).expect(200);
  });

  it('signs an account out of every device', async () => {
    const boss = await admin();
    const target = await member();

    await act(boss.agent, target.user.id, 'sign-out-all').expect(200);

    await target.agent.get('/api/workspaces').expect(401);
    expect(await rowOf(target.user.id)).toMatchObject({ banned: false });
  });

  it('ends the admin rights of a revoked admin on their next request', async () => {
    const boss = await admin();
    const other = await admin();
    await read(other.agent).expect(200);

    await act(boss.agent, other.user.id, 'revoke-admin').expect(200);

    await read(other.agent).expect(403);
  });

  it('refuses what a rule forbids with its code, and changes nothing', async () => {
    const boss = await admin();
    const other = await admin();
    const unverified = await member();
    await db
      .update(users)
      .set({ emailVerified: false })
      .where(eq(users.id, unverified.user.id));
    const disabled = await member();
    await act(boss.agent, disabled.user.id, 'disable').expect(200);

    for (const [userId, action, code] of [
      [boss.user.id, 'disable', 'SELF_ACTION'],
      [boss.user.id, 'revoke-admin', 'SELF_ACTION'],
      [boss.user.id, 'sign-out-all', 'SELF_ACTION'],
      [other.user.id, 'disable', 'TARGET_IS_ADMIN'],
      [unverified.user.id, 'grant-admin', 'NOT_VERIFIED'],
      [disabled.user.id, 'grant-admin', 'TARGET_DISABLED'],
    ] as const) {
      const before = await stateOf(userId);
      const response = await act(boss.agent, userId, action).expect(409);
      expect(response.body.code).toBe(code);
      expect(Object.keys(response.body).sort()).toEqual(['code', 'message']);
      expect(await stateOf(userId)).toEqual(before);
    }
    await act(boss.agent, other.user.id, 'disable', {
      reason: 'a'.repeat(201),
    }).expect(400);
  });

  it('records each change once, and nothing for a request that changes nothing', async () => {
    const boss = await admin();
    const target = await member();
    const id = target.user.id;
    const run = async (...actions: (typeof ACTIONS)[number][]) => {
      for (const action of actions) {
        await act(boss.agent, id, action).expect(200);
      }
    };

    // Each action twice: the second one has nothing left to do.
    await run('grant-admin', 'grant-admin', 'revoke-admin', 'revoke-admin');
    await run('sign-out-all', 'sign-out-all');
    await run('disable', 'disable', 'enable', 'enable');

    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetUserId, id))
      .orderBy(auditLogs.createdAt);
    expect(rows.map((row) => row.action)).toEqual([
      'admin.grant',
      'admin.revoke',
      'user.sign_out_all',
      'user.disable',
      'user.enable',
    ]);
    expect(new Set(rows.map((row) => row.actorUserId))).toEqual(
      new Set([boss.user.id]),
    );
  });

  it('leaves one admin when the last two revoke each other at once', async () => {
    const one = await admin();
    const two = await admin();

    for (let round = 0; round < 5; round += 1) {
      await db.update(users).set({ role: 'user' });
      await db
        .update(users)
        .set({ role: 'admin' })
        .where(inArray(users.id, [one.user.id, two.user.id]));
      await db.delete(auditLogs);

      const statuses = (
        await Promise.all([
          act(one.agent, two.user.id, 'revoke-admin'),
          act(two.agent, one.user.id, 'revoke-admin'),
        ])
      ).map((response) => response.status);

      expect(statuses.sort()).toEqual([200, 403]);
      expect(
        await db.select().from(users).where(eq(users.role, 'admin')),
      ).toHaveLength(1);
      expect(await db.select().from(auditLogs)).toMatchObject([
        { action: 'admin.revoke' },
      ]);
    }
  });
});
