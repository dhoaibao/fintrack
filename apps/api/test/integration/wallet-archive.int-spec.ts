import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  budgetPeriod,
  debtsViewSchema,
  goalsViewSchema,
  quickAddParseSchema,
  walletArchivePreviewSchema,
  walletArchiveResultSchema,
  walletSchema,
  type Wallet,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type pg from 'pg';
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
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { budgetStartDays } from '../../src/budget/budget.schema.js';
import { DB, PG_POOL } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { recurringRules } from '../../src/transaction/recurring-rule.schema.js';
import { WalletArchiveService } from '../../src/wallet/wallet-archive.service.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { fakeModel } from './support/fake-model.js';
import { withOneFreeConnection } from './support/one-connection.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

type Response = { body: unknown };

/** The paths that a refusal names. */
const paths = (response: Response) =>
  apiErrorSchema
    .parse(response.body)
    .details?.map((detail) => detail.path.join('.'));

describe('wallet archive', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.5', 10);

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

  async function member(name: string) {
    const m = await recurringMember(app, db, name, uniqueIp());
    const list = async (): Promise<Wallet[]> =>
      (
        (await m.agent.get(`${m.base}/wallets`).expect(200)).body
          .wallets as unknown[]
      ).map((wallet) => walletSchema.parse(wallet));
    const wallet = async (values: Record<string, unknown> = {}) =>
      walletSchema.parse(
        (
          await m.agent
            .post(`${m.base}/wallets`)
            .send({
              type: 'ewallet',
              name: `Ví ${randomUUID().slice(0, 8)}`,
              openingBalance: '0',
              ...values,
            })
            .expect(201)
        ).body,
      ).id;
    const preview = async (walletId: string) =>
      walletArchivePreviewSchema.parse(
        (await m.agent.get(`${m.base}/wallets/${walletId}/archive`).expect(200))
          .body,
      );
    const archive = (walletId: string, shown = { rules: 0, goals: 0 }) =>
      m.agent.post(`${m.base}/wallets/${walletId}/archive`).send(shown);
    const restore = (walletId: string) =>
      m.agent.post(`${m.base}/wallets/${walletId}/restore`);
    const add = (values: Record<string, unknown>) =>
      m.agent.post(`${m.base}/transactions`).send({
        kind: 'expense',
        amount: '5000',
        walletId: m.walletId,
        categoryId: m.foodId,
        occurredAt: `${localToday()}T10:00:00+07:00`,
        ...values,
      });
    const goal = async (values: Record<string, unknown>) => {
      const response = await m.agent.post(`${m.base}/goals`).send({
        kind: 'sinking',
        name: `Mục tiêu ${randomUUID().slice(0, 8)}`,
        icon: 'gift',
        target: '15000000',
        deadline: addDays(localToday(), 200).slice(0, 7),
        ...values,
      });
      if (response.status !== 201) {
        throw new Error(`No goal: ${JSON.stringify(response.body)}`);
      }
      return goalsViewSchema.parse(response.body);
    };
    const goals = async () =>
      goalsViewSchema.parse(
        (await m.agent.get(`${m.base}/goals`).expect(200)).body,
      ).goals;
    const card = async (owed: string) => {
      const response = await m.agent.post(`${m.base}/debts`).send({
        kind: 'credit_card',
        name: 'Thẻ VIB',
        icon: 'card',
        aprBps: 2800,
        owed,
        minPayment: '640000',
        statementDay: 20,
        dueDay: 5,
        newWallet: {
          name: `Visa ${randomUUID().slice(0, 8)}`,
          creditLimit: '20000000',
        },
      });
      if (response.status !== 201) {
        throw new Error(`No card: ${JSON.stringify(response.body)}`);
      }
      const view = debtsViewSchema.parse(response.body);
      return view.debts.at(-1)!;
    };
    const rules = () =>
      db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.workspaceId, m.workspaceId));
    return {
      ...m,
      list,
      wallet,
      preview,
      archive,
      restore,
      add,
      goal,
      goals,
      card,
      rulesStored: rules,
    };
  }

  it('refuses a balance, a goal’s wallet, and an owed card, and changes nothing (AC-1)', async () => {
    const m = await member('An');
    const holding = await m.wallet({ openingBalance: '3180000' });
    const saving = await m.wallet();
    await m.goal({ walletId: saving });
    const card = await m.card('6420000');
    const before = await m.list();

    for (const [walletId, refusal] of [
      [holding, 'balance'],
      [saving, 'goal'],
      [card.walletId!, 'debt'],
    ] as const) {
      expect((await m.preview(walletId)).refusal).toBe(refusal);
      const response = await m.archive(walletId).expect(409);
      expect(paths(response)).toEqual([refusal]);
    }
    expect(await m.list()).toEqual(before);
    expect(before.every((wallet) => wallet.archivedAt === null)).toBe(true);
  });

  it('refuses counts that changed, a member, and another workspace (AC-1)', async () => {
    const owner = await member('Bình');
    const guest = await member('Chi');
    const walletId = await owner.wallet();
    await owner.createRule({ walletId });
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });
    const before = await owner.list();
    const one = `${owner.base}/wallets/${walletId}`;

    expect(await owner.preview(walletId)).toEqual({
      refusal: null,
      rules: 1,
      goals: 0,
    });
    const changed = await owner.archive(walletId).expect(409);
    expect(paths(changed)).toEqual(['counts']);
    await guest.agent.get(`${one}/archive`).expect(200);
    await guest.agent
      .post(`${one}/archive`)
      .send({ rules: 1, goals: 0 })
      .expect(403);
    await guest.agent.post(`${one}/restore`).expect(403);
    await guest.agent
      .get(`${guest.base}/wallets/${walletId}/archive`)
      .expect(404);
    await guest.agent
      .post(`${guest.base}/wallets/${walletId}/archive`)
      .send({ rules: 1, goals: 0 })
      .expect(404);
    await guest.agent
      .post(`${guest.base}/wallets/${walletId}/restore`)
      .expect(404);
    await owner.agent.post(`${one}/archive`).send({ rules: 1 }).expect(400);

    expect(await owner.list()).toEqual(before);
    expect((await owner.rulesStored())[0]!.pausedAt).toBeNull();
  });

  it('archives with the rules and goals that use the wallet, and restores alone (AC-2)', async () => {
    const m = await member('Dung');
    const walletId = await m.wallet();
    const running = await m.createRule({ walletId });
    const paused = await m.createRule({ walletId });
    await m.agent.post(`${m.rules}/${paused.id}/pause`).expect(200);
    const ended = await m.createRule({ walletId });
    await db
      .update(recurringRules)
      .set({ nextRunOn: null })
      .where(eq(recurringRules.id, ended.id));
    const auto = (enabled: boolean) => ({
      enabled,
      amount: '1500000',
      day: 5,
      walletId,
    });
    const newWallet = (name: string) => ({
      name,
      type: 'bank',
      openingBalance: '0',
    });
    await m.goal({ newWallet: newWallet('Sổ một'), auto: auto(true) });
    await m.goal({ newWallet: newWallet('Sổ hai'), auto: auto(false) });
    const order = (await m.list()).map((wallet) => wallet.id);

    const shown = await m.preview(walletId);
    expect(shown).toEqual({ refusal: null, rules: 1, goals: 1 });
    const result = walletArchiveResultSchema.parse(
      (await m.archive(walletId, { rules: 1, goals: 1 }).expect(200)).body,
    );

    expect(result).toMatchObject({ rules: 1, goals: 1 });
    expect(result.wallet.archivedAt).not.toBeNull();
    const stored = new Map(
      (await m.rulesStored()).map((rule) => [rule.id, rule]),
    );
    expect(stored.get(running.id)).toMatchObject({
      pauseReason: 'wallet_invalid',
    });
    expect(stored.get(paused.id)).toMatchObject({ pauseReason: 'owner' });
    expect(stored.get(ended.id)).toMatchObject({ pausedAt: null });
    const kept = await m.goals();
    for (const goal of kept) {
      expect(goal.auto).toMatchObject({
        enabled: false,
        amount: 1_500_000n,
        day: 5,
        walletId,
      });
    }
    expect(kept).toHaveLength(2);
    const again = await m.archive(walletId).expect(409);
    expect(paths(again)).toEqual(['archived']);

    const back = walletSchema.parse(
      (await m.restore(walletId).expect(200)).body,
    );
    expect(back.archivedAt).toBeNull();
    await m.restore(walletId).expect(200);
    expect((await m.list()).map((wallet) => wallet.id)).toEqual(order);
    expect(
      (await m.rulesStored()).find((rule) => rule.id === running.id)!.pausedAt,
    ).not.toBeNull();
    expect((await m.goals()).map((goal) => goal.auto!.enabled)).toEqual([
      false,
      false,
    ]);
  });

  it('takes no new use of an archived wallet, and lets old ones keep it (AC-3)', async () => {
    const m = await member('Giang');
    const closed = await m.wallet({ name: 'Ví đóng' });
    // First in the order, so that quick add would take it by default.
    await m.agent
      .put(`${m.base}/wallets/order`)
      .send({ ids: [closed, m.walletId] })
      .expect(200);
    const spent = (await m.add({ walletId: closed }).expect(201)).body as {
      id: string;
    };
    await m
      .add({ kind: 'income', walletId: closed, categoryId: m.salaryId })
      .expect(201);
    const gone = (
      await m
        .add({
          kind: 'transfer',
          walletId: closed,
          toWalletId: m.walletId,
          categoryId: undefined,
        })
        .expect(201)
    ).body as { id: string };
    await m
      .add({
        kind: 'transfer',
        walletId: m.walletId,
        toWalletId: closed,
        categoryId: undefined,
      })
      .expect(201);
    await m.agent.delete(`${m.base}/transactions/${gone.id}`).expect(204);
    // The deleted transfer left the wallet 5000 up, which one more takes out.
    await m.add({ walletId: closed }).expect(201);
    const rule = await m.createRule({ walletId: closed });
    const view = await m.goal({
      newWallet: { name: 'Sổ', type: 'bank', openingBalance: '0' },
      auto: { enabled: true, amount: '1000', day: 5, walletId: closed },
    });
    const goalPath = `${m.base}/goals/${view.goals[0]!.id}`;
    const card = await m.card('100000');
    fakeModel(app, { walletId: closed });
    const parse = async (text: string) =>
      quickAddParseSchema.parse(
        (
          await m.agent
            .post(`${m.base}/quick-add/parses`)
            .send({ text })
            .expect(201)
        ).body,
      );
    const item = (index: number, walletId: string) => ({
      index,
      option: null,
      kind: 'expense',
      amount: '35000',
      title: 'phở',
      categoryId: m.foodId,
      walletId,
      occurredAt: localToday(),
      split: null,
    });
    const waiting = await parse('phở 35k, cafe 20k');
    expect(waiting.items[0]!.parsed.walletId).toBe(closed);
    await m.agent
      .post(`${m.base}/quick-add/parses/${waiting.id}/save`)
      .send({ items: [item(0, m.walletId)], pending: [item(1, closed)] })
      .expect(201);
    await m.archive(closed, { rules: 1, goals: 1 }).expect(200);

    const refused = async (
      request: PromiseLike<Response & { status: number }>,
      path: string,
    ) => {
      const response = await request;
      expect(response.status, path).toBe(400);
      expect(paths(response)).toContain(path);
    };
    await refused(m.add({ walletId: closed }), 'walletId');
    await refused(
      m.add({
        kind: 'transfer',
        walletId: m.walletId,
        toWalletId: closed,
        categoryId: undefined,
      }),
      'toWalletId',
    );
    // A model that names no wallet, as for one that it is not offered.
    fakeModel(app);
    const fresh = await parse('phở 35k');
    expect(fresh.items[0]!.parsed.walletId).toBe(m.walletId);
    await refused(
      m.agent
        .post(`${m.base}/quick-add/parses/${fresh.id}/save`)
        .send({ items: [item(0, closed)] }),
      'items.0.walletId',
    );
    const other = await parse('phở 35k, cafe 20k');
    await refused(
      m.agent
        .post(`${m.base}/quick-add/parses/${other.id}/save`)
        .send({ items: [item(0, m.walletId)], pending: [item(1, closed)] }),
      'pending.0.walletId',
    );
    const confirmed = { ...item(1, closed), index: undefined };
    await refused(
      m.agent
        .post(`${m.base}/quick-add/parses/${waiting.id}/pending/1/confirm`)
        .send(confirmed),
      'walletId',
    );
    await refused(
      m.agent.post(m.rules).send(m.ruleInput({ walletId: closed })),
      'walletId',
    );
    await refused(m.agent.post(`${m.rules}/${rule.id}/resume`), 'walletId');
    await refused(
      m.agent.post(`${m.base}/goals`).send({
        kind: 'sinking',
        name: 'Mới',
        icon: 'gift',
        target: '1000000',
        deadline: addDays(localToday(), 200).slice(0, 7),
        walletId: closed,
      }),
      'walletId',
    );
    await refused(
      m.agent
        .post(`${goalPath}/contributions`)
        .send({ direction: 'in', amount: '1', walletId: closed }),
      'walletId',
    );
    const auto = (enabled: boolean) => ({
      auto: { enabled, amount: '2000', day: 6, walletId: closed },
    });
    await refused(m.agent.patch(goalPath).send(auto(true)), 'auto.walletId');
    await refused(
      m.agent
        .post(`${m.base}/debts/${card.id}/payments`)
        .send({ amount: '1000', walletId: closed }),
      'walletId',
    );

    // What already holds the wallet may keep it.
    await m.agent.patch(goalPath).send(auto(false)).expect(200);
    await m.agent
      .put(`${m.base}/transactions/${spent.id}`)
      .send({
        kind: 'expense',
        amount: '5000',
        walletId: closed,
        categoryId: m.foodId,
        occurredAt: `${localToday()}T10:00:00+07:00`,
        title: 'Sửa',
      })
      .expect(200);
    await m.agent.post(`${m.base}/transactions/${gone.id}/undo`).expect(200);
    await m.agent
      .patch(`${m.rules}/${rule.id}`)
      .send({ amount: '46000', walletId: closed })
      .expect(200);

    await m.restore(closed).expect(200);
    await m.add({ walletId: closed }).expect(201);
  });

  it('refuses the leftover move into an archived wallet (AC-3)', async () => {
    const m = await member('Hà');
    const startDay = Math.min(Number(addDays(localToday(), -5).slice(8)), 28);
    const budget = `${m.base}/budget`;
    await m.agent
      .post(budget)
      .send({ method: 'jars', income: '20000000', startDay })
      .expect(201);
    const open = budgetPeriod(localToday(), startDay);
    const ended = budgetPeriod(addDays(open.start, -1), startDay);
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: ended.start })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    await m
      .add({
        amount: '17500000',
        occurredAt: `${addDays(ended.start, 1)}T10:00:00+07:00`,
      })
      .expect(201);
    expect(
      await app.get(BudgetWriteService).closeDuePeriods(m.workspaceId),
    ).toBe(1);
    await m.agent
      .patch(`${budget}/automation`)
      .send({ suggestLeftover: true })
      .expect(200);
    const to = await m.wallet({ type: 'savings' });
    const move = () =>
      m.agent.post(`${budget}/leftover`).send({
        periodStart: ended.start,
        amount: '1000000',
        walletId: m.walletId,
        toWalletId: to,
      });
    await m.archive(to).expect(200);

    const response = await move().expect(400);

    expect(paths(response)).toContain('toWalletId');
    await m.restore(to).expect(200);
    await move().expect(200);
  });

  // A read that asks the pool while a transaction holds its connection stops
  // the API once every connection is held that way.
  it('previews a card’s wallet on one connection', async () => {
    const m = await member('Thu');
    const owing = await m.card('6420000');
    const paid = await m.card('0');
    const preview = (walletId: string) =>
      withOneFreeConnection(app.get<pg.Pool>(PG_POOL), () =>
        app.get(WalletArchiveService).preview(m.workspaceId, walletId),
      );

    expect(await preview(owing.walletId!)).toEqual({
      refusal: 'debt',
      rules: 0,
      goals: 0,
    });
    expect(await preview(paid.walletId!)).toEqual({
      refusal: null,
      rules: 0,
      goals: 0,
    });
  });

  it('archives a card’s wallet on one connection', async () => {
    const m = await member('Khoa');
    const paid = await m.card('0');

    const result = await withOneFreeConnection(app.get<pg.Pool>(PG_POOL), () =>
      app
        .get(WalletArchiveService)
        .archive(m.workspaceId, m.userId, paid.walletId!, {
          rules: 0,
          goals: 0,
        }),
    );

    expect(result).toMatchObject({ rules: 0, goals: 0 });
    expect(result.wallet.archivedAt).not.toBeNull();
  });
});
