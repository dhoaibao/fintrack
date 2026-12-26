import {
  SYSTEM_NAMES,
  addMonths,
  budgetViewSchema,
  monthOf,
  type BudgetMethod,
  type WalletType,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetService } from '../../src/budget/budget.service.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { addDays, localToday } from './support/recurring.js';

const LAST_MONTH = addMonths(monthOf(localToday()), -1);

describe('what the savings jar counts (ADR-095)', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.29', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  /** An owner with a plan, a cash wallet, a bank wallet, and a savings one. */
  async function planned(
    name: string,
    method: BudgetMethod = 'fifty_thirty_twenty',
  ) {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
    });
    const list = await agent.get('/api/workspaces').expect(200);
    const workspaceId = list.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const budget = `${base}/budget`;
    const cash = (await agent.get(`${base}/wallets`).expect(200)).body
      .wallets[0].id as string;

    const wallet = async (
      type: WalletType,
      title: string,
      openingBalance = '5000000',
    ) =>
      (
        await agent
          .post(`${base}/wallets`)
          .send({ type, name: title, openingBalance })
          .expect(201)
      ).body.id as string;
    const bank = await wallet('bank', 'Ngân hàng');
    const savings = await wallet('savings', 'Để dành');

    await agent.post(budget).send({ method }).expect(201);

    const move = async (
      walletId: string,
      toWalletId: string,
      amount: string,
      day = localToday(),
    ) => {
      await agent
        .post(`${base}/transactions`)
        .send({
          kind: 'transfer',
          amount,
          walletId,
          toWalletId,
          occurredAt: `${day}T10:00:00+07:00`,
        })
        .expect(201);
    };
    const view = async (month?: string) =>
      budgetViewSchema.parse(
        (
          await agent
            .get(budget)
            .query(month ? { month } : {})
            .expect(200)
        ).body,
      );
    /** What was set aside, and what each jar holds. */
    const counted = async (month?: string) => {
      const read = await view(month);
      return {
        setAside: read.setAside,
        spentTotal: read.spentTotal,
        jars: Object.fromEntries(
          read.buckets.map((bucket) => [bucket.key, bucket.spent]),
        ),
      };
    };

    return {
      agent,
      workspaceId,
      base,
      budget,
      cash,
      bank,
      savings,
      wallet,
      move,
      view,
      counted,
    };
  }

  it('counts a transfer into savings in the savings jar, not as spending (AC-1)', async () => {
    for (const method of ['fifty_thirty_twenty', 'jars'] as const) {
      const m = await planned('An', method);
      const before = await m.counted();
      expect(before.setAside).toBe(0n);

      await m.move(m.bank, m.savings, '1000000');

      const after = await m.counted();
      expect(after.setAside).toBe(1_000_000n);
      expect(after.spentTotal).toBe(0n);
      expect(after.jars).toEqual({ ...before.jars, savings: 1_000_000n });
    }
  });

  it('takes off what left, ignores a move between savings, and stops at 0 (AC-2)', async () => {
    const m = await planned('Bình');
    const other = await m.wallet('savings', 'Để dành thêm');

    await m.move(m.bank, m.savings, '1000000');
    await m.move(m.savings, m.cash, '300000');
    await m.move(m.savings, other, '200000');
    expect((await m.counted()).setAside).toBe(700_000n);

    await m.move(m.savings, m.cash, '900000');
    const after = await m.counted();
    expect(after.setAside).toBe(0n);
    expect(after.jars.savings).toBe(0n);
    expect(after.spentTotal).toBe(0n);
  });

  it('counts the wallets that are savings now (AC-3)', async () => {
    const m = await planned('Chi');
    const goalWallet = await m.wallet('bank', 'Quỹ du lịch', '0');
    const goal = await m.agent
      .post(`${m.base}/goals`)
      .send({
        kind: 'sinking',
        name: 'Du lịch',
        icon: 'plane',
        target: '20000000',
        deadline: addDays(localToday(), 120).slice(0, 7),
        walletId: goalWallet,
      })
      .expect(201);

    await m.move(m.bank, goalWallet, '400000');
    await m.move(m.bank, m.savings, '1000000');
    expect((await m.counted()).setAside).toBe(1_400_000n);

    const goalId = (goal.body.goals as { id: string }[])[0]!.id;
    await m.agent.delete(`${m.base}/goals/${goalId}`).expect(204);
    expect((await m.counted()).setAside).toBe(1_000_000n);

    await m.agent
      .patch(`${m.base}/wallets/${goalWallet}`)
      .send({ type: 'savings' })
      .expect(200);
    expect((await m.counted()).setAside).toBe(1_400_000n);

    // Only an empty wallet is archived; an adjustment is no transfer.
    await m.agent
      .patch(`${m.base}/wallets/${m.savings}`)
      .send({ balance: '0' })
      .expect(200);
    await m.agent
      .post(`${m.base}/wallets/${m.savings}/archive`)
      .send({ rules: 0, goals: 0 })
      .expect(200);
    expect((await m.counted()).setAside).toBe(1_400_000n);

    await m.agent
      .patch(`${m.base}/wallets/${goalWallet}`)
      .send({ type: 'bank' })
      .expect(200);
    expect((await m.counted()).setAside).toBe(1_000_000n);
  });

  it('counts no income, opening balance, or adjustment (AC-4)', async () => {
    const m = await planned('Dũng');
    const categories = (await m.agent.get(`${m.base}/categories`).expect(200))
      .body.categories as { id: string; name: string }[];

    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'income',
        amount: '2000000',
        walletId: m.savings,
        categoryId: categories.find((each) => each.name === 'Lương')!.id,
        occurredAt: `${localToday()}T10:00:00+07:00`,
      })
      .expect(201);
    await m.agent
      .patch(`${m.base}/wallets/${m.savings}`)
      .send({ balance: '9000000' })
      .expect(200);

    expect((await m.counted()).setAside).toBe(0n);
  });

  it('leaves the freedom jar and the other methods as they were (AC-5)', async () => {
    const jars = await planned('Giang', 'jars');
    await jars.move(jars.bank, jars.savings, '1000000');
    expect((await jars.counted()).jars.freedom).toBe(0n);

    for (const method of ['envelopes', 'zero_based'] as const) {
      const m = await planned('Hà', method);
      await m.move(m.bank, m.savings, '1000000');
      expect((await m.counted()).setAside).toBe(0n);
    }
  });

  it('counts a late transfer of an earlier month in that month', async () => {
    const m = await planned('Khoa');
    await m.move(m.bank, m.savings, '1000000', `${LAST_MONTH}-01`);
    expect((await m.counted(LAST_MONTH)).setAside).toBe(1_000_000n);

    await m.move(m.bank, m.savings, '500000', `${LAST_MONTH}-28`);
    const after = await m.counted(LAST_MONTH);
    expect(after.setAside).toBe(1_500_000n);
    expect(after.jars.savings).toBe(1_500_000n);
    expect((await m.counted()).setAside).toBe(0n);
  });

  it('takes what was set aside off the trend', async () => {
    const m = await planned('Nam');
    const categories = (await m.agent.get(`${m.base}/categories`).expect(200))
      .body.categories as { id: string; name: string }[];
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'income',
        amount: '10000000',
        walletId: m.bank,
        categoryId: categories.find((each) => each.name === 'Lương')!.id,
        occurredAt: `${LAST_MONTH}-01T10:00:00+07:00`,
      })
      .expect(201);
    await m.move(m.bank, m.savings, '1000000', `${LAST_MONTH}-01`);
    await m.move(m.bank, m.savings, '400000');

    const trend = await app.get(BudgetService).recentLeft(m.workspaceId, {
      today: localToday(),
      since: `${LAST_MONTH}-01`,
      count: 2,
    });
    // This month stands on the income of the last one.
    expect(trend.map((point) => point.left)).toEqual([9_000_000n, 9_600_000n]);
  });

  it('does not count a leftover that the earlier budget moved (AC-8)', async () => {
    const m = await planned('Minh');
    // As it was recorded before ADR-105, in either language.
    for (const title of Object.values(SYSTEM_NAMES.leftoverTransfer)) {
      await db.insert(transactions).values({
        workspaceId: m.workspaceId,
        kind: 'transfer',
        amount: 2_000_000n,
        walletId: m.bank,
        toWalletId: m.savings,
        occurredAt: new Date(),
        title,
        source: 'transfer',
      });
    }
    expect((await m.counted()).setAside).toBe(0n);

    // One that the user types is theirs, whatever it is called.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        title: SYSTEM_NAMES.leftoverTransfer.vi,
        amount: '300000',
        walletId: m.bank,
        toWalletId: m.savings,
        occurredAt: `${localToday()}T10:00:00+07:00`,
      })
      .expect(201);
    expect((await m.counted()).setAside).toBe(300_000n);
  });
});
