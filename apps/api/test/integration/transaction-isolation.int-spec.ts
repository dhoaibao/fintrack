import { apiErrorSchema } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

describe('Bookkeeping workspace isolation (AC-5)', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('192.0.2', 10);

  async function createMemberWithWorkspace(name: string) {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
    });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;

    const walletsRes = await agent
      .get(`/api/workspaces/${workspaceId}/wallets`)
      .expect(200);
    const walletId = walletsRes.body.wallets[0].id as string;

    const catsRes = await agent
      .get(`/api/workspaces/${workspaceId}/categories`)
      .expect(200);
    const categoryId = (
      catsRes.body.categories as Array<{ id: string; kind: string }>
    ).find((c) => c.kind === 'expense')!.id;

    return { agent, workspaceId, walletId, categoryId };
  }

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents user B from reading or modifying workspace A bookkeeping data', async () => {
    const userA = await createMemberWithWorkspace('User A');
    const userB = await createMemberWithWorkspace('User B');

    const createdRes = await userA.agent
      .post(`/api/workspaces/${userA.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '35000',
        walletId: userA.walletId,
        categoryId: userA.categoryId,
        occurredAt: '2026-11-26T08:15:00+07:00',
        note: 'Bí mật của A',
      })
      .expect(201);
    const txAId = createdRes.body.id as string;

    // 1. User B hitting workspace A's path gets 403 FORBIDDEN on every endpoint.
    const forbiddenCalls = [
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/wallets`),
      userB.agent
        .post(`/api/workspaces/${userA.workspaceId}/wallets`)
        .send({ type: 'cash', name: 'Hack', openingBalance: '0' }),
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/categories`),
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/transactions`),
      userB.agent
        .post(`/api/workspaces/${userA.workspaceId}/transactions`)
        .send({
          kind: 'expense',
          amount: '1000',
          walletId: userA.walletId,
          categoryId: userA.categoryId,
          occurredAt: '2026-11-26T08:15:00+07:00',
        }),
      userB.agent.get(
        `/api/workspaces/${userA.workspaceId}/transactions/${txAId}`,
      ),
      userB.agent
        .put(`/api/workspaces/${userA.workspaceId}/transactions/${txAId}`)
        .send({
          kind: 'expense',
          amount: '1000',
          walletId: userA.walletId,
          categoryId: userA.categoryId,
          occurredAt: '2026-11-26T08:15:00+07:00',
        }),
      userB.agent.delete(
        `/api/workspaces/${userA.workspaceId}/transactions/${txAId}`,
      ),
      userB.agent.post(
        `/api/workspaces/${userA.workspaceId}/transactions/${txAId}/undo`,
      ),
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/overview`),
    ];

    for (const req of forbiddenCalls) {
      const res = await req;
      expect(res.status).toBe(403);
      expect(apiErrorSchema.strict().parse(res.body).code).toBe('FORBIDDEN');
    }

    // 2. User B hitting B's own workspace path with A's transaction id gets 404 NOT_FOUND.
    const notFoundCalls = [
      userB.agent.get(
        `/api/workspaces/${userB.workspaceId}/transactions/${txAId}`,
      ),
      userB.agent
        .put(`/api/workspaces/${userB.workspaceId}/transactions/${txAId}`)
        .send({
          kind: 'expense',
          amount: '99000',
          walletId: userB.walletId,
          categoryId: userB.categoryId,
          occurredAt: '2026-11-26T08:15:00+07:00',
        }),
      userB.agent.delete(
        `/api/workspaces/${userB.workspaceId}/transactions/${txAId}`,
      ),
      userB.agent.post(
        `/api/workspaces/${userB.workspaceId}/transactions/${txAId}/undo`,
      ),
    ];

    for (const req of notFoundCalls) {
      const res = await req;
      expect(res.status).toBe(404);
      expect(apiErrorSchema.strict().parse(res.body).code).toBe('NOT_FOUND');
    }

    // 3. User B's lists and overview never leak A's data.
    const listB = await userB.agent
      .get(`/api/workspaces/${userB.workspaceId}/transactions`)
      .expect(200);
    expect(listB.body.days).toEqual([]);

    const overviewB = await userB.agent
      .get(`/api/workspaces/${userB.workspaceId}/overview`)
      .expect(200);
    expect(overviewB.body).toEqual({
      totalAssets: '0',
      monthIncome: '0',
      monthExpense: '0',
      todayTransactions: [],
    });

    // 4. User A's transaction remains completely intact.
    const fetchedA = await userA.agent
      .get(`/api/workspaces/${userA.workspaceId}/transactions/${txAId}`)
      .expect(200);
    expect(fetchedA.body.amount).toBe('35000');
    expect(fetchedA.body.note).toBe('Bí mật của A');
  });
});
