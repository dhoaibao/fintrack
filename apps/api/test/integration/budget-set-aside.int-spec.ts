import {
  budgetPeriod,
  budgetViewSchema,
  type BudgetMethod,
  type BudgetPeriod,
  type WalletType,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { BudgetService } from '../../src/budget/budget.service.js';
import {
  budgetPeriodSnapshots,
  budgetStartDays,
} from '../../src/budget/budget.schema.js';
import type { BudgetSnapshot } from '../../src/budget/budget.snapshot.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { addDays, localToday } from './support/recurring.js';

/** A start day that opened the current period at least five days ago. */
function startDayLongOpen(): number {
  return Math.min(Number(addDays(localToday(), -5).slice(8)), 28);
}

describe('what the savings jar counts (ADR-095)', () => {
  let app: INestApplication;
  let db: Db;
  let job: BudgetWriteService;
  const uniqueIp = createIpAllocator('198.18.29', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    job = app.get(BudgetWriteService);
  });

  afterAll(async () => {
    await app.close();
  });

  /** An owner with a plan, a cash wallet, a bank wallet, and a savings one. */
  async function planned(
    name: string,
    options: { method?: BudgetMethod; ended?: number } = {},
  ) {
    const { method = 'fifty_thirty_twenty', ended = 0 } = options;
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

    const startDay = startDayLongOpen();
    await agent
      .post(budget)
      .send({ method, income: '10000000', startDay })
      .expect(201);
    const open = budgetPeriod(localToday(), startDay);
    let last: BudgetPeriod = open;
    for (let index = 0; index < ended; index += 1) {
      last = budgetPeriod(addDays(last.start, -1), startDay);
    }
    if (ended > 0) {
      await db
        .update(budgetStartDays)
        .set({ effectiveFrom: last.start })
        .where(eq(budgetStartDays.workspaceId, workspaceId));
    }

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
    const view = async (periodStart?: string) =>
      budgetViewSchema.parse(
        (
          await agent
            .get(budget)
            .query(periodStart ? { periodStart } : {})
            .expect(200)
        ).body,
      );
    /** What was set aside, and what each jar holds. */
    const counted = async (periodStart?: string) => {
      const read = await view(periodStart);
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
      open,
      last,
      move,
      view,
      counted,
    };
  }

  it('counts a transfer into savings in the savings jar, not as spending (AC-1)', async () => {
    for (const method of ['fifty_thirty_twenty', 'jars'] as const) {
      const m = await planned('An', { method });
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
    const jars = await planned('Giang', { method: 'jars' });
    await jars.move(jars.bank, jars.savings, '1000000');
    expect((await jars.counted()).jars.freedom).toBe(0n);

    for (const method of ['envelopes', 'zero_based'] as const) {
      const m = await planned('Hà', { method });
      await m.move(m.bank, m.savings, '1000000');
      expect((await m.counted()).setAside).toBe(0n);
    }
  });

  it('freezes it when the owner or the job closes a period (AC-6)', async () => {
    for (const byJob of [false, true]) {
      const m = await planned('Khoa', { ended: 1 });
      await m.move(m.bank, m.savings, '1000000', m.last.start);

      if (byJob) {
        expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
      } else {
        await m.agent
          .post(`${m.budget}/close`)
          .send({ periodStart: m.last.start })
          .expect(200);
      }
      await m.move(m.bank, m.savings, '500000', m.last.start);

      const closed = await m.counted(m.last.start);
      expect(closed.setAside).toBe(1_000_000n);
      expect(closed.jars.savings).toBe(1_000_000n);
    }
  });

  it('reads a period closed before savings were counted as before (AC-7)', async () => {
    const m = await planned('Lan', { ended: 1 });
    await job.closeDuePeriods(m.workspaceId);
    const [row] = await db
      .select({ snapshot: budgetPeriodSnapshots.snapshot })
      .from(budgetPeriodSnapshots)
      .where(eq(budgetPeriodSnapshots.workspaceId, m.workspaceId));
    const older = { ...(row!.snapshot as BudgetSnapshot) };
    delete older.setAside;
    await db
      .update(budgetPeriodSnapshots)
      .set({ snapshot: older })
      .where(eq(budgetPeriodSnapshots.workspaceId, m.workspaceId));
    await m.agent
      .patch(`${m.budget}/automation`)
      .send({ suggestLeftover: true })
      .expect(200);

    expect((await m.counted(m.last.start)).setAside).toBe(0n);
    const automation = await m.agent.get(`${m.budget}/automation`).expect(200);
    expect(automation.body.leftover.amount).toBe('10000000');
  });

  it('takes what was set aside off the trend and the leftover offer', async () => {
    const m = await planned('Nam', { ended: 1 });
    await m.move(m.bank, m.savings, '1000000', m.last.start);
    await m.move(m.bank, m.savings, '400000');
    await job.closeDuePeriods(m.workspaceId);
    await m.agent
      .patch(`${m.budget}/automation`)
      .send({ suggestLeftover: true })
      .expect(200);

    const automation = await m.agent.get(`${m.budget}/automation`).expect(200);
    expect(automation.body.leftover.amount).toBe('9000000');

    const trend = await app.get(BudgetService).recentLeft(m.workspaceId, {
      today: localToday(),
      since: m.last.start,
      count: 2,
    });
    expect(trend.map((point) => point.left)).toEqual([9_000_000n, 9_600_000n]);
  });

  it('does not count the leftover of an earlier period (AC-8)', async () => {
    const m = await planned('Minh', { ended: 1 });
    await job.closeDuePeriods(m.workspaceId);
    await m.agent
      .patch(`${m.budget}/automation`)
      .send({ suggestLeftover: true })
      .expect(200);

    await m.agent
      .post(`${m.budget}/leftover`)
      .send({
        periodStart: m.last.start,
        amount: '2000000',
        walletId: m.bank,
        toWalletId: m.savings,
      })
      .expect(200);
    expect((await m.counted()).setAside).toBe(0n);

    // One that the user types is theirs, whatever it is called.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        title: 'Chuyển sang Tiết kiệm',
        amount: '300000',
        walletId: m.bank,
        toWalletId: m.savings,
        occurredAt: `${localToday()}T10:00:00+07:00`,
      })
      .expect(201);
    expect((await m.counted()).setAside).toBe(300_000n);
  });
});
