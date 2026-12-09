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
    // So that A can add a provider profile.
    vi.stubEnv('AI_MASTER_KEY', 'a1'.repeat(32));
    app = await createApp(AppModule, { logger: false });
    await app.init();
    vi.unstubAllEnvs();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps pending quick-add items inside their workspace', async () => {
    const userA = await createMemberWithWorkspace('Pending A');
    const userB = await createMemberWithWorkspace('Pending B');
    const quickAdd = (workspaceId: string, path = '') =>
      `/api/workspaces/${workspaceId}/quick-add/parses${path}`;
    const parse = async (owner: typeof userA) => {
      const res = await owner.agent
        .post(quickAdd(owner.workspaceId))
        .send({ text: 'cf 35k, grab 52k' })
        .expect(201);
      const date = res.body.items[0].parsed.occurredAt as string;
      const item = (index: number, changes: Record<string, unknown> = {}) => ({
        index,
        option: null,
        kind: 'expense',
        amount: index === 0 ? '35000' : '52000',
        title: index === 0 ? 'cf' : 'grab',
        walletId: owner.walletId,
        categoryId: owner.categoryId,
        occurredAt: date,
        split: null,
        ...changes,
      });
      return { id: res.body.id as string, item };
    };
    const a = await parse(userA);
    const waiting = { ...a.item(1), categoryId: null };
    await userA.agent
      .post(quickAdd(userA.workspaceId, `/${a.id}/save`))
      .send({ items: [a.item(0)], pending: [waiting] })
      .expect(201);
    // The index is in the path of a confirm.
    const confirmation: Record<string, unknown> = { ...a.item(1) };
    delete confirmation.index;

    // A non-member gets 403 on every new route.
    const forbidden = [
      userB.agent.get(quickAdd(userA.workspaceId, '/pending')),
      userB.agent
        .post(quickAdd(userA.workspaceId, `/${a.id}/pending/1/confirm`))
        .send(confirmation),
      userB.agent.delete(quickAdd(userA.workspaceId, `/${a.id}/pending/1`)),
    ];
    for (const req of forbidden) {
      const res = await req;
      expect(res.status).toBe(403);
      expect(apiErrorSchema.strict().parse(res.body).code).toBe('FORBIDDEN');
    }

    // Another workspace's parse is not found there, and its list is empty.
    const notFound = [
      userB.agent
        .post(quickAdd(userB.workspaceId, `/${a.id}/pending/1/confirm`))
        .send({
          ...confirmation,
          walletId: userB.walletId,
          categoryId: userB.categoryId,
        }),
      userB.agent.delete(quickAdd(userB.workspaceId, `/${a.id}/pending/1`)),
    ];
    for (const req of notFound) {
      const res = await req;
      expect(res.status).toBe(404);
      expect(apiErrorSchema.strict().parse(res.body).code).toBe('NOT_FOUND');
    }
    await userB.agent
      .get(quickAdd(userB.workspaceId, '/pending'))
      .expect(200, { items: [] });

    // A foreign wallet or category is refused in the pending part of a save.
    const b = await parse(userB);
    for (const [field, value] of [
      ['walletId', userA.walletId],
      ['categoryId', userA.categoryId],
    ] as const) {
      const res = await userB.agent
        .post(quickAdd(userB.workspaceId, `/${b.id}/save`))
        .send({
          items: [b.item(0)],
          pending: [b.item(1, { [field]: value })],
        })
        .expect(400);
      const error = apiErrorSchema.strict().parse(res.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.details?.map((detail) => detail.path)).toEqual([
        ['pending', 0, field],
      ]);
    }

    // The same holds when confirming, and the item stays pending.
    for (const [field, value] of [
      ['walletId', userB.walletId],
      ['categoryId', userB.categoryId],
    ] as const) {
      const res = await userA.agent
        .post(quickAdd(userA.workspaceId, `/${a.id}/pending/1/confirm`))
        .send({ ...confirmation, [field]: value })
        .expect(400);
      expect(
        apiErrorSchema
          .strict()
          .parse(res.body)
          .details?.map((detail) => detail.path),
      ).toEqual([[field]]);
    }
    const listA = await userA.agent
      .get(quickAdd(userA.workspaceId, '/pending'))
      .expect(200);
    expect(listA.body.items).toHaveLength(1);
    await userA.agent
      .post(quickAdd(userA.workspaceId, `/${a.id}/pending/1/confirm`))
      .send(confirmation)
      .expect(201);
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
    const parsedRes = await userA.agent
      .post(`/api/workspaces/${userA.workspaceId}/quick-add/parses`)
      .send({ text: 'cf 35k' })
      .expect(201);
    const parseAId = parsedRes.body.id as string;
    const quickAddItem = (owner: { walletId: string; categoryId: string }) => ({
      index: 0,
      option: null,
      kind: 'expense',
      amount: '35000',
      title: 'cf',
      walletId: owner.walletId,
      categoryId: owner.categoryId,
      occurredAt: parsedRes.body.items[0].parsed.occurredAt as string,
      split: null,
    });
    const quickAdd = (workspaceId: string, path = '') =>
      `/api/workspaces/${workspaceId}/quick-add/parses${path}`;
    const providers = (workspaceId: string, path = '') =>
      `/api/workspaces/${workspaceId}/ai-providers${path}`;
    const providerSettings = {
      protocol: 'openai',
      name: 'Của A',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-test',
      temperature: 0.2,
      timeoutMs: 15_000,
      enabled: true,
    };
    const providerRes = await userA.agent
      .post(providers(userA.workspaceId))
      .send({ ...providerSettings, apiKey: 'sk-secret-of-user-a' })
      .expect(201);
    const providerAId = providerRes.body.id as string;

    // 1. User B hitting workspace A's path gets 403 FORBIDDEN on every endpoint.
    const forbiddenCalls = [
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/wallets`),
      userB.agent
        .post(`/api/workspaces/${userA.workspaceId}/wallets`)
        .send({ type: 'cash', name: 'Hack', openingBalance: '0' }),
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/categories`),
      userB.agent.get(`/api/workspaces/${userA.workspaceId}/merchant-rules`),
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
      userB.agent.post(quickAdd(userA.workspaceId)).send({ text: 'cf 35k' }),
      userB.agent.get(quickAdd(userA.workspaceId, '/figures')),
      userB.agent
        .post(quickAdd(userA.workspaceId, `/${parseAId}/save`))
        .send({ items: [quickAddItem(userA)] }),
      userB.agent.post(quickAdd(userA.workspaceId, `/${parseAId}/undo`)),
      userB.agent.get(providers(userA.workspaceId)),
      userB.agent
        .post(providers(userA.workspaceId))
        .send({ ...providerSettings, apiKey: 'sk-secret-of-user-b' }),
      userB.agent
        .put(providers(userA.workspaceId, '/order'))
        .send({ ids: [providerAId] }),
      userB.agent
        .put(providers(userA.workspaceId, `/${providerAId}`))
        .send({ ...providerSettings, name: 'Hack' }),
      userB.agent.delete(providers(userA.workspaceId, `/${providerAId}`)),
      userB.agent
        .post(providers(userA.workspaceId, '/test'))
        .send({ ...providerSettings, apiKey: 'sk-secret-of-user-b' }),
      userB.agent.post(providers(userA.workspaceId, `/${providerAId}/test`)),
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
      userB.agent
        .post(quickAdd(userB.workspaceId, `/${parseAId}/save`))
        .send({ items: [quickAddItem(userB)] }),
      userB.agent.post(quickAdd(userB.workspaceId, `/${parseAId}/undo`)),
      userB.agent
        .put(providers(userB.workspaceId, `/${providerAId}`))
        .send({ ...providerSettings, name: 'Hack' }),
      userB.agent.delete(providers(userB.workspaceId, `/${providerAId}`)),
      userB.agent.post(providers(userB.workspaceId, `/${providerAId}/test`)),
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

    // A has parsed this month, and B has not yet.
    const figuresB = await userB.agent
      .get(quickAdd(userB.workspaceId, '/figures'))
      .expect(200);
    expect(figuresB.body).toMatchObject({ parses: 0, saved: 0 });

    // A save cannot reference another workspace's wallet or category.
    const parsedB = await userB.agent
      .post(quickAdd(userB.workspaceId))
      .send({ text: 'cf 35k' })
      .expect(201);
    const foreignReferences = [
      { item: { walletId: userA.walletId }, field: 'walletId' },
      { item: { categoryId: userA.categoryId }, field: 'categoryId' },
    ];
    for (const { item, field } of foreignReferences) {
      const res = await userB.agent
        .post(quickAdd(userB.workspaceId, `/${parsedB.body.id}/save`))
        .send({ items: [{ ...quickAddItem(userB), ...item }] })
        .expect(400);
      const error = apiErrorSchema.strict().parse(res.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.details?.map((detail) => detail.path)).toEqual([
        ['items', 0, field],
      ]);
    }
    await userB.agent
      .get(`/api/workspaces/${userB.workspaceId}/transactions`)
      .expect(200, { days: [] });

    // A's parse was neither saved nor changed, so A can still save it.
    await userA.agent
      .post(quickAdd(userA.workspaceId, `/${parseAId}/save`))
      .send({ items: [quickAddItem(userA)] })
      .expect(201);

    // The rule that A's save learned is A's alone.
    await userA.agent
      .get(`/api/workspaces/${userA.workspaceId}/merchant-rules`)
      .expect(200, {
        rules: [
          {
            pattern: 'cf',
            categoryId: userA.categoryId,
            walletId: null,
            title: 'cf',
          },
        ],
      });
    await userB.agent
      .get(`/api/workspaces/${userB.workspaceId}/merchant-rules`)
      .expect(200, { rules: [] });

    // B cannot put A's provider into an order, and sees none of A's.
    const reorderRes = await userB.agent
      .put(providers(userB.workspaceId, '/order'))
      .send({ ids: [providerAId] })
      .expect(400);
    expect(
      apiErrorSchema
        .strict()
        .parse(reorderRes.body)
        .details?.map((detail) => detail.path),
    ).toEqual([['ids']]);
    await userB.agent
      .get(providers(userB.workspaceId))
      .expect(200, { providers: [] });
    await userA.agent
      .get(providers(userA.workspaceId))
      .expect(200, { providers: [providerRes.body] });

    // 4. User A's transaction remains completely intact.
    const fetchedA = await userA.agent
      .get(`/api/workspaces/${userA.workspaceId}/transactions/${txAId}`)
      .expect(200);
    expect(fetchedA.body.amount).toBe('35000');
    expect(fetchedA.body.note).toBe('Bí mật của A');
  });
});
