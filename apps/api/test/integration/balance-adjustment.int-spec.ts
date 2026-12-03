import { randomUUID } from 'node:crypto';
import {
  ADJUSTMENT_TITLE,
  apiErrorSchema,
  debtsViewSchema,
  MAX_VND_AMOUNT,
  overviewInsightsSchema,
  overviewSchema,
  transactionListSchema,
  walletSchema,
  type Wallet,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { runInWorkspace } from '../../src/database/workspace-scope.js';
import { recurringRules } from '../../src/transaction/recurring-rule.schema.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { WalletService } from '../../src/wallet/wallet.service.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { localToday, recurringMember } from './support/recurring.js';

type Response = { body: unknown };

const paths = (response: Response) =>
  apiErrorSchema
    .parse(response.body)
    .details?.map((detail) => detail.path.join('.'));

/** Noon of the 15th, `back` months ago, on the workspace's clock. */
function noon(back: number): string {
  const [year, month] = localToday().split('-').map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month - 1 - back, 15));
  return `${date.toISOString().slice(0, 10)}T12:00:00+07:00`;
}

describe('balance adjustment', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.6', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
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
              type: 'bank',
              name: `Ví ${randomUUID().slice(0, 8)}`,
              openingBalance: '5000000',
              ...values,
            })
            .expect(201)
        ).body,
      ).id;
    const balanceOf = async (walletId: string) =>
      (await list()).find((each) => each.id === walletId)!.balance;
    const set = (walletId: string, balance: bigint, more: object = {}) =>
      m.agent
        .patch(`${m.base}/wallets/${walletId}`)
        .send({ balance: balance.toString(), ...more });
    const rows = (walletId: string) =>
      db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, m.workspaceId),
            eq(transactions.walletId, walletId),
          ),
        );
    const add = (values: Record<string, unknown>) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount: '100000',
          walletId: m.walletId,
          categoryId: m.foodId,
          occurredAt: `${localToday()}T10:00:00+07:00`,
          ...values,
        })
        .expect(201);
    return { ...m, list, wallet, balanceOf, set, rows, add };
  }

  it('records the difference to the wanted balance in the edit (AC-1)', async () => {
    const m = await member('An');
    const walletId = await m.wallet();

    const up = walletSchema.parse(
      (await m.set(walletId, 7_000_000n, { name: 'MoMo' }).expect(200)).body,
    );
    expect(up).toMatchObject({ name: 'MoMo', balance: 7_000_000n });
    await m.set(walletId, 6_250_000n).expect(200);
    await m.set(walletId, 6_250_000n).expect(200);

    expect(await m.balanceOf(walletId)).toBe(6_250_000n);
    const stored = await m.rows(walletId);
    expect(
      stored
        .map(({ kind, amount, categoryId, toWalletId, title, source }) => ({
          kind,
          amount,
          categoryId,
          toWalletId,
          title,
          source,
        }))
        .sort((a, b) => a.kind.localeCompare(b.kind)),
    ).toEqual(
      [
        { kind: 'adjustment_in', amount: 2_000_000n },
        { kind: 'adjustment_out', amount: 750_000n },
      ].map((each) => ({
        ...each,
        categoryId: null,
        toWalletId: null,
        title: ADJUSTMENT_TITLE,
        source: 'manual',
      })),
    );
    expect((await m.list()).find((each) => each.id === walletId)).toMatchObject(
      {
        openingBalance: 5_000_000n,
      },
    );
  });

  it('refuses what takes no adjustment, and keeps an adjustment as it is (AC-2)', async () => {
    const m = await member('Bình');
    const other = await member('Chi');
    const walletId = await m.wallet();
    const credit = await m.wallet({
      type: 'credit',
      openingBalance: '0',
      creditLimit: '1000000',
    });
    const closed = await m.wallet({ openingBalance: '0' });
    await m.agent
      .post(`${m.base}/wallets/${closed}/archive`)
      .send({ rules: 0, goals: 0 })
      .expect(200);
    const deep = await m.wallet({ openingBalance: '0' });
    await m.add({ walletId: deep, amount: MAX_VND_AMOUNT.toString() });
    const before = await m.list();

    for (const [id, balance] of [
      [credit, 5n],
      [closed, 5n],
      [closed, 0n],
      [deep, MAX_VND_AMOUNT],
    ] as const) {
      const response = await m.set(id, balance, { name: 'Đổi' }).expect(400);
      expect(paths(response)).toEqual(['balance']);
    }
    await other.agent
      .patch(`${other.base}/wallets/${walletId}`)
      .send({ balance: '1' })
      .expect(404);
    await other.agent
      .patch(`${m.base}/wallets/${walletId}`)
      .send({ balance: '1' })
      .expect(403);
    expect(await m.list()).toEqual(before);

    await m.set(walletId, 5_750_000n).expect(200);
    const [row] = await m.rows(walletId);
    const one = `${m.base}/transactions/${row!.id}`;
    await m.agent
      .put(one)
      .send({
        kind: 'income',
        amount: '1',
        walletId,
        categoryId: m.salaryId,
        occurredAt: row!.occurredAt.toISOString(),
      })
      .expect(409);
    expect(await m.rows(walletId)).toEqual([row]);
    await m.agent.delete(one).expect(204);
    expect(await m.balanceOf(walletId)).toBe(5_000_000n);
    await m.agent.post(`${one}/undo`).expect(200);
    expect(await m.balanceOf(walletId)).toBe(5_750_000n);
  });

  it('moves balances and total assets, and no other figure (AC-3)', async () => {
    const m = await member('Dung');
    // The series starts no earlier than the workspace.
    await db
      .update(workspaces)
      .set({ createdAt: new Date(noon(2)) })
      .where(eq(workspaces.id, m.workspaceId));
    const kept = await m.wallet({ openingBalance: '1000000' });
    const left = await m.wallet({
      openingBalance: '500000',
      includeInNetWorth: false,
    });
    await m.add({ kind: 'income', categoryId: m.salaryId, amount: '300000' });
    await m.add({});
    await m.add({
      kind: 'transfer',
      walletId: kept,
      toWalletId: left,
      categoryId: undefined,
    });
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);
    const read = async () => ({
      overview: overviewSchema.parse(
        (await m.agent.get(`${m.base}/overview`).expect(200)).body,
      ),
      insights: overviewInsightsSchema.parse(
        (await m.agent.get(`${m.base}/overview/insights`).expect(200)).body,
      ),
      budget: (await m.agent.get(`${m.base}/budget`).expect(200))
        .body as object,
      days: transactionListSchema.parse(
        (await m.agent.get(`${m.base}/transactions`).expect(200)).body,
      ).days,
    });
    const before = await read();

    await m.set(kept, 1_400_000n).expect(200);
    await m.set(left, 100_000n).expect(200);
    // One of last month, which only the series can tell from one of today.
    await db
      .update(transactions)
      .set({ occurredAt: new Date(noon(1)) })
      .where(
        and(
          eq(transactions.workspaceId, m.workspaceId),
          eq(transactions.walletId, kept),
          eq(transactions.kind, 'adjustment_in'),
        ),
      );
    const after = await read();

    expect(await m.balanceOf(kept)).toBe(1_400_000n);
    expect(await m.balanceOf(left)).toBe(100_000n);
    const gain = after.overview.totalAssets - before.overview.totalAssets;
    expect(gain).toBe(500_000n);
    expect(
      after.insights.assets.map(
        (point, index) => point.total - before.insights.assets[index]!.total,
      ),
    ).toEqual([0n, 500_000n, 500_000n]);
    expect(after.overview.monthIncome).toBe(before.overview.monthIncome);
    expect(after.overview.monthExpense).toBe(before.overview.monthExpense);
    expect(after.insights.income).toEqual(before.insights.income);
    expect(after.insights.spending).toEqual(before.insights.spending);
    expect(after.insights.suggestions).toEqual(before.insights.suggestions);
    expect(after.budget).toEqual(before.budget);
    const today = (days: typeof after.days) =>
      days.find((day) => day.date === localToday())!;
    expect(today(after.days)).toMatchObject({
      income: today(before.days).income,
      expense: today(before.days).expense,
    });
    const filtered = transactionListSchema.parse(
      (await m.agent.get(`${m.base}/transactions?walletId=${left}`).expect(200))
        .body,
    );
    expect(
      filtered.days.flatMap((day) => day.transactions.map((tx) => tx.kind)),
    ).toContain('adjustment_out');
  });

  it('lets a reorder pass a write that holds wallets, and no archive (AC-5)', async () => {
    const m = await member('Giang');
    const first = await m.wallet({ openingBalance: '0' });
    const second = await m.wallet({ openingBalance: '0' });
    const service = app.get(WalletService);
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    let locked!: () => void;
    const ready = new Promise<void>((done) => (locked = done));
    const write = runInWorkspace(db, m.workspaceId, async (tx) => {
      await service.findForWrite(m.workspaceId, [first, second], tx);
      locked();
      await held;
    });
    await ready;

    try {
      await service.reorder(m.workspaceId, [second, first, m.walletId]);
      const archive = m.agent
        .post(`${m.base}/wallets/${first}/archive`)
        .send({ rules: 0, goals: 0 })
        .then((response) => response.status);
      const early = await Promise.race([
        archive,
        new Promise((done) => setTimeout(() => done('waiting'), 700)),
      ]);
      expect(early).toBe('waiting');
      release();
      await write;
      expect(await archive).toBe(200);
    } finally {
      release();
    }
    expect((await m.list()).map((wallet) => wallet.id)).toEqual([
      second,
      first,
      m.walletId,
    ]);
  });

  it('gives an archived wallet no next date and no amount owed (AC-5)', async () => {
    const m = await member('Hà');
    const walletId = await m.wallet({ openingBalance: '0' });
    const ended = await m.createRule({ walletId });
    await db
      .update(recurringRules)
      .set({ nextRunOn: null })
      .where(eq(recurringRules.id, ended.id));
    await m.agent
      .post(`${m.base}/wallets/${walletId}/archive`)
      .send({ rules: 0, goals: 0 })
      .expect(200);
    const rule = () =>
      db.select().from(recurringRules).where(eq(recurringRules.id, ended.id));
    const stored = await rule();

    const rescheduled = await m.agent
      .patch(`${m.rules}/${ended.id}`)
      .send({ rrule: 'FREQ=DAILY;INTERVAL=2', startsOn: localToday() })
      .expect(400);

    expect(paths(rescheduled)).toEqual(['walletId']);
    expect(await rule()).toEqual(stored);

    // The schedule that it has is not a new one, so the wallet is kept.
    await m.agent
      .patch(`${m.rules}/${ended.id}`)
      .send({
        rrule: ended.rrule,
        startsOn: ended.startsOn,
        title: 'Đã xong',
      })
      .expect(200);
    expect(await rule()).toMatchObject([{ title: 'Đã xong', nextRunOn: null }]);

    const created = await m.agent
      .post(`${m.base}/debts`)
      .send({
        kind: 'credit_card',
        name: 'Thẻ VIB',
        icon: 'card',
        aprBps: 2800,
        owed: '0',
        minPayment: '640000',
        statementDay: 20,
        dueDay: 5,
        newWallet: { name: 'VIB Visa', creditLimit: '20000000' },
      })
      .expect(201);
    const card = debtsViewSchema.parse(created.body).debts[0]!;
    await m.agent
      .post(`${m.base}/wallets/${card.walletId}/archive`)
      .send({ rules: 0, goals: 0 })
      .expect(200);
    const one = `${m.base}/debts/${card.id}`;

    const owed = await m.agent.patch(one).send({ owed: '1000' }).expect(400);
    expect(paths(owed)).toEqual(['owed']);
    await m.agent.patch(one).send({ owed: '0' }).expect(200);
    const paid = await m.agent
      .post(`${one}/payments`)
      .send({ amount: '1', walletId: m.walletId })
      .expect(409);
    expect(paths(paid)).toEqual(['card']);
    expect(
      debtsViewSchema.parse(
        (await m.agent.get(`${m.base}/debts`).expect(200)).body,
      ).debts[0]!.owed,
    ).toBe(0n);
  });
});
