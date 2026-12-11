import {
  apiErrorSchema,
  budgetAutomationSchema,
  budgetPeriod,
  budgetViewSchema,
  type BudgetMethod,
  type BudgetPeriod,
} from '@fintrack/shared';
import { Logger, type INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import {
  budgetPeriodSnapshots,
  budgetStartDays,
} from '../../src/budget/budget.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { GoalService } from '../../src/goal/goal.service.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { addDays, localToday } from './support/recurring.js';

const MAX = '999999999999999';

/**
 * A start day that opened the current period at least five days ago, so the
 * period before it is past its one day of grace on any day this runs.
 */
function startDayLongOpen(): number {
  return Math.min(Number(addDays(localToday(), -5).slice(8)), 28);
}

describe('the automation rules of the budget', () => {
  let app: INestApplication;
  let db: Db;
  let job: BudgetWriteService;
  const uniqueIp = createIpAllocator('198.18.8', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    job = app.get(BudgetWriteService);
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * An owner with a plan whose first period lies `ended` periods before the open
   * one. Setup confirms the day that holds today, so it is moved back.
   */
  async function planned(
    name: string,
    options: { method?: BudgetMethod; income?: string; ended?: number } = {},
  ) {
    const { method = 'jars', income = '10000000', ended = 0 } = options;
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
    });
    const list = await agent.get('/api/workspaces').expect(200);
    const workspaceId = list.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const budget = `${base}/budget`;
    const walletId = (await agent.get(`${base}/wallets`).expect(200)).body
      .wallets[0].id as string;
    const categoryId = new Map(
      (
        (await agent.get(`${base}/categories`).expect(200)).body.categories as {
          id: string;
          name: string;
        }[]
      ).map((category) => [category.name, category.id]),
    );

    const startDay = startDayLongOpen();
    await agent.post(budget).send({ method, income, startDay }).expect(201);
    const open = budgetPeriod(localToday(), startDay);
    const periods: BudgetPeriod[] = [];
    let period = open;
    for (let index = 0; index < ended; index += 1) {
      period = budgetPeriod(addDays(period.start, -1), startDay);
      periods.unshift(period);
    }
    if (periods[0]) {
      await db
        .update(budgetStartDays)
        .set({ effectiveFrom: periods[0].start })
        .where(eq(budgetStartDays.workspaceId, workspaceId));
    }

    const entry = (
      kind: 'income' | 'expense',
      date: string,
      amount: string,
      category: string,
    ) =>
      agent
        .post(`${base}/transactions`)
        .send({
          kind,
          amount,
          walletId,
          categoryId: categoryId.get(category)!,
          occurredAt: `${date}T10:00:00+07:00`,
        })
        .expect(201);
    const salary = (date: string, amount: string) =>
      entry('income', date, amount, 'Lương');
    const spend = (date: string, amount: string) =>
      entry('expense', date, amount, 'Ăn uống');

    const view = async () =>
      budgetViewSchema.parse((await agent.get(budget).expect(200)).body);
    const automation = async () =>
      budgetAutomationSchema.parse(
        (await agent.get(`${budget}/automation`).expect(200)).body,
      );
    const patch = (body: object) =>
      agent.patch(`${budget}/automation`).send(body);
    const transfers = () =>
      db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, workspaceId),
            eq(transactions.kind, 'transfer'),
          ),
        );
    const allRows = () =>
      db
        .select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.workspaceId, workspaceId));
    const snapshots = () =>
      db
        .select()
        .from(budgetPeriodSnapshots)
        .where(eq(budgetPeriodSnapshots.workspaceId, workspaceId))
        .orderBy(asc(budgetPeriodSnapshots.periodStart));
    const savings = async () =>
      (
        await agent
          .post(`${base}/wallets`)
          .send({ type: 'bank', name: 'Tiết kiệm', openingBalance: '0' })
          .expect(201)
      ).body as { id: string };

    return {
      agent,
      userId: user.id,
      workspaceId,
      base,
      budget,
      walletId,
      startDay,
      open,
      periods,
      salary,
      spend,
      view,
      automation,
      patch,
      transfers,
      allRows,
      snapshots,
      savings,
    };
  }

  type Member = Awaited<ReturnType<typeof planned>>;

  /** The jar limit of the essentials, which is 55% of the plan income. */
  async function essentialsLimit(m: Member) {
    const view = await m.view();
    return {
      income: view.plan!.income,
      revision: view.plan!.revision,
      limit: view.buckets.find((bucket) => bucket.key === 'essentials')!.limit,
    };
  }

  it('sets the income from the salary once for a period (AC-1)', async () => {
    const m = await planned('An', { ended: 1 });
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
    await m.salary(m.open.start, '25000000');
    await m.patch({ splitOnPayday: true }).expect(200);
    const before = await essentialsLimit(m);
    const rows = (await m.allRows()).length;

    expect(await job.splitPayday(m.workspaceId)).toBe(true);

    const after = await essentialsLimit(m);
    expect(after).toEqual({
      income: 25_000_000n,
      revision: before.revision + 1,
      limit: 13_750_000n,
    });
    expect((await m.automation()).splitPeriodStart).toBe(m.open.start);
    // The plan only: no transaction was written.
    expect((await m.allRows()).length).toBe(rows);

    expect(await job.splitPayday(m.workspaceId)).toBe(false);
    // Neither a later salary nor the owner's own income is followed.
    await m.salary(m.open.start, '5000000');
    expect(await job.splitPayday(m.workspaceId)).toBe(false);
    expect((await essentialsLimit(m)).income).toBe(25_000_000n);
  });

  it('does not split again when a new start day moves the open period (AC-5)', async () => {
    const m = await planned('Vy', { ended: 1 });
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
    await m.salary(localToday(), '25000000');
    await m.patch({ splitOnPayday: true }).expect(200);
    expect(await job.splitPayday(m.workspaceId)).toBe(true);
    // A start day that came after the open period began, so the start moves up.
    const movedStart = [1, 2, 3, 4, 5]
      .map((days) => addDays(m.open.start, days))
      .find((day) => Number(day.slice(8)) <= 28)!;

    await m.agent
      .post(`${m.budget}/start-day`)
      .send({ startDay: Number(movedStart.slice(8)) })
      .expect(200);

    expect((await m.view()).period.start).toBe(movedStart);
    expect((await m.automation()).splitPeriodStart).toBe(movedStart);
    // Closing the cut period removes the other thing that would hold it back.
    await m.agent
      .post(`${m.budget}/close`)
      .send({ periodStart: m.open.start })
      .expect(200);
    expect(await job.splitPayday(m.workspaceId)).toBe(false);
    expect((await essentialsLimit(m)).income).toBe(25_000_000n);
  });

  it('splits once when two runs overlap (AC-1)', async () => {
    const m = await planned('Bình');
    await m.salary(m.open.start, '20000000');
    await m.patch({ splitOnPayday: true }).expect(200);
    const before = await essentialsLimit(m);

    const results = await Promise.all([
      job.splitPayday(m.workspaceId),
      job.splitPayday(m.workspaceId),
      job.splitPayday(m.workspaceId),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await essentialsLimit(m)).toMatchObject({
      income: 20_000_000n,
      revision: before.revision + 1,
    });
  });

  it('closes a period that is due, and splits after it, in one run (AC-1)', async () => {
    const m = await planned('Chi', { ended: 1 });
    await m.salary(m.open.start, '30000000');
    await m.patch({ splitOnPayday: true }).expect(200);
    expect(await m.snapshots()).toHaveLength(0);

    const run = new PlanningRunService(
      {} as QueueService,
      job,
      app.get(RecurringRuleService),
      app.get(GoalService),
      app.get(DebtService),
      app.get(NotificationCenterService),
    );
    const logged = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => {});
    try {
      await run.run();
    } finally {
      logged.mockRestore();
    }

    expect(await m.snapshots()).toHaveLength(1);
    expect((await essentialsLimit(m)).income).toBe(30_000_000n);
    // The snapshot of the ended period keeps the income it closed with.
    expect((await m.snapshots())[0]!.income).toBe(10_000_000n);
  });

  it('leaves the plan alone where a rule does not apply (AC-2)', async () => {
    const off = await planned('Dũng');
    await off.salary(off.open.start, '20000000');
    expect(await job.splitPayday(off.workspaceId)).toBe(false);
    expect((await off.view()).plan!.income).toBe(10_000_000n);

    for (const method of ['envelopes', 'zero_based'] as const) {
      const m = await planned(`Giang ${method}`, { method });
      await m.salary(m.open.start, '20000000');
      await m.patch({ splitOnPayday: true }).expect(200);
      const before = await m.view();
      expect(await job.splitPayday(m.workspaceId)).toBe(false);
      expect(await m.view()).toEqual(before);
    }

    // An ended period that is still open keeps the plan as it is for it.
    const waiting = await planned('Hà', { ended: 1 });
    await waiting.salary(waiting.open.start, '20000000');
    await waiting.patch({ splitOnPayday: true }).expect(200);
    expect(await job.splitPayday(waiting.workspaceId)).toBe(false);
    expect((await waiting.view()).plan!.income).toBe(10_000_000n);
    await waiting.agent
      .post(`${waiting.budget}/close`)
      .send({ periodStart: waiting.periods[0]!.start })
      .expect(200);
    expect(await job.splitPayday(waiting.workspaceId)).toBe(true);
    expect((await waiting.view()).plan!.income).toBe(20_000_000n);
  });

  it('does not split an ended period, nor without a salary (AC-2)', async () => {
    const m = await planned('Khoa', { ended: 1 });
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
    await m.patch({ splitOnPayday: true }).expect(200);
    expect(await job.splitPayday(m.workspaceId)).toBe(false);

    // A salary of the period before, and income of another category, are not it.
    await m.salary(m.periods[0]!.start, '20000000');
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'income',
        amount: '9000000',
        walletId: m.walletId,
        categoryId: (
          (await m.agent.get(`${m.base}/categories`)).body.categories as {
            id: string;
            name: string;
          }[]
        ).find((category) => category.name === 'Thưởng')!.id,
        occurredAt: `${m.open.start}T10:00:00+07:00`,
      })
      .expect(201);
    expect(await job.splitPayday(m.workspaceId)).toBe(false);
    expect((await m.view()).plan!.income).toBe(10_000_000n);
  });

  it('leaves a salary past the cap of one amount (AC-2)', async () => {
    const m = await planned('Lan');
    await m.salary(m.open.start, MAX);
    await m.salary(m.open.start, MAX);
    await m.patch({ splitOnPayday: true }).expect(200);
    const before = await m.view();

    expect(await job.splitPayday(m.workspaceId)).toBe(false);

    expect(await m.view()).toEqual(before);
    expect((await m.automation()).splitPeriodStart).toBeNull();
  });

  it('lets a member read and only the owner change a switch (AC-3)', async () => {
    const owner = await planned('Minh');
    const guest = await planned('Nga');
    const stranger = await planned('Oanh');
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });

    expect(await owner.automation()).toEqual({
      splitOnPayday: false,
      suggestLeftover: false,
      splitPeriodStart: null,
      leftover: null,
    });
    const revision = (await owner.view()).plan!.revision;

    const first = await owner.patch({ splitOnPayday: true }).expect(200);
    expect(budgetAutomationSchema.parse(first.body)).toMatchObject({
      splitOnPayday: true,
      suggestLeftover: false,
    });
    // The other switch is sent alone, so the first stays as it is.
    const second = await owner.patch({ suggestLeftover: true }).expect(200);
    expect(budgetAutomationSchema.parse(second.body)).toMatchObject({
      splitOnPayday: true,
      suggestLeftover: true,
    });
    await owner.patch({ splitOnPayday: false }).expect(200);
    expect(await owner.automation()).toMatchObject({
      splitOnPayday: false,
      suggestLeftover: true,
    });
    expect((await owner.view()).plan!.revision).toBe(revision + 3);

    await owner.patch({}).expect(400);
    await owner.patch({ splitOnPayday: 'yes' }).expect(400);
    await owner.patch({ income: '5' }).expect(400);

    const seen = await guest.agent
      .get(`${owner.budget}/automation`)
      .expect(200);
    expect(budgetAutomationSchema.parse(seen.body).suggestLeftover).toBe(true);
    const refused = await guest.agent
      .patch(`${owner.budget}/automation`)
      .send({ splitOnPayday: true })
      .expect(403);
    expect(apiErrorSchema.parse(refused.body).code).toBe('FORBIDDEN');
    await guest.agent
      .post(`${owner.budget}/leftover`)
      .send({
        periodStart: owner.open.start,
        amount: '1',
        walletId: owner.walletId,
        toWalletId: guest.walletId,
      })
      .expect(403);

    await stranger.agent.get(`${owner.budget}/automation`).expect(403);
    expect((await stranger.automation()).suggestLeftover).toBe(false);
  });

  it('has no switch to change before there is a plan (AC-3)', async () => {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name: 'Phúc',
      ip: uniqueIp(),
    });
    const list = await agent.get('/api/workspaces').expect(200);
    const budget = `/api/workspaces/${list.body.workspaces[0].id}/budget`;
    await agent
      .patch(`${budget}/automation`)
      .send({ splitOnPayday: true })
      .expect(409);
    const read = await agent.get(`${budget}/automation`).expect(200);
    expect(budgetAutomationSchema.parse(read.body).splitOnPayday).toBe(false);
  });

  it('offers the leftover of the newest closed period only (AC-4)', async () => {
    const m = await planned('Quân', { income: '20000000', ended: 2 });
    await m.spend(addDays(m.periods[0]!.start, 1), '4000000');
    await m.spend(addDays(m.periods[1]!.start, 1), '17500000');
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(2);

    // Off: no offer, whatever was left.
    expect((await m.automation()).leftover).toBeNull();
    await m.patch({ suggestLeftover: true }).expect(200);
    const offer = (await m.automation()).leftover;
    expect(offer).toEqual({
      periodStart: m.periods[1]!.start,
      periodEnd: m.periods[1]!.end,
      amount: 2_500_000n,
    });
    const body = (await m.agent.get(`${m.budget}/automation`)).body;
    expect(body.leftover.amount).toBe('2500000');

    // Overspent: nothing was left.
    const spent = await planned('Sơn', { income: '1000000', ended: 1 });
    await spent.spend(addDays(spent.periods[0]!.start, 1), '1500000');
    expect(await job.closeDuePeriods(spent.workspaceId)).toBe(1);
    await spent.patch({ suggestLeftover: true }).expect(200);
    expect((await spent.automation()).leftover).toBeNull();
  });

  /** A closed period that left 2.500.000 and a savings wallet to move it to. */
  async function withOffer(name: string) {
    const m = await planned(name, { income: '20000000', ended: 1 });
    await m.spend(addDays(m.periods[0]!.start, 1), '17500000');
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
    await m.patch({ suggestLeftover: true }).expect(200);
    const to = await m.savings();
    const move = (amount: string, extra: Record<string, unknown> = {}) =>
      m.agent.post(`${m.budget}/leftover`).send({
        periodStart: m.periods[0]!.start,
        amount,
        walletId: m.walletId,
        toWalletId: to.id,
        ...extra,
      });
    return { ...m, to, move };
  }

  it('titles the transfer in the owner’s language (ADR-090)', async () => {
    const m = await withOffer('Uyên');
    await db
      .update(users)
      .set({ language: 'en' })
      .where(eq(users.id, m.userId));

    await m.move('1000000').expect(200);

    expect((await m.transfers()).map((each) => each.title)).toEqual([
      'Transfer to Savings',
    ]);
  });

  it('moves the leftover once, on the owner’s confirmation (AC-5)', async () => {
    const m = await withOffer('Tâm');
    const snapshots = await m.snapshots();
    const plan = await essentialsLimit(m);

    const done = await m.move('2000000').expect(200);

    expect(budgetAutomationSchema.parse(done.body).leftover).toBeNull();
    const [transfer, ...rest] = await m.transfers();
    expect(rest).toEqual([]);
    expect(transfer).toMatchObject({
      kind: 'transfer',
      amount: 2_000_000n,
      walletId: m.walletId,
      toWalletId: m.to.id,
      title: 'Chuyển sang Tiết kiệm',
      source: 'transfer',
    });
    // Limits and the frozen period do not change; only the revision moves.
    expect(await m.snapshots()).toEqual(snapshots);
    expect(await essentialsLimit(m)).toEqual({
      ...plan,
      revision: plan.revision + 1,
    });

    const replay = await m.move('2000000').expect(409);
    expect(apiErrorSchema.parse(replay.body).code).toBe('CONFLICT');
    expect(await m.transfers()).toHaveLength(1);
  });

  it('writes one transfer when two confirmations race (AC-5)', async () => {
    for (const name of ['Uyên', 'Vân', 'Xuân']) {
      const m = await withOffer(name);
      const statuses = (
        await Promise.all([m.move('1000000'), m.move('1000000')])
      )
        .map((response) => response.status)
        .sort();
      expect(statuses).toEqual([200, 409]);
      expect(await m.transfers()).toHaveLength(1);
    }
  });

  it('refuses an older period, a larger amount, and a wrong wallet (AC-5)', async () => {
    const m = await withOffer('Yến');
    const stranger = await planned('Zung');

    await m.move('2500001').expect(400);
    await m.move('0').expect(400);
    await m.move('1000000', { toWalletId: m.walletId }).expect(400);
    await m.move('1000000', { toWalletId: stranger.walletId }).expect(400);
    await m.move('1000000', { periodStart: m.open.start }).expect(409);
    await m
      .move('1000000', { periodStart: addDays(m.periods[0]!.start, -30) })
      .expect(409);
    expect(await m.transfers()).toHaveLength(0);

    // Nothing was spent by those: the offer is still there, and may be moved.
    expect((await m.automation()).leftover?.amount).toBe(2_500_000n);
    await m.move('2500000').expect(200);
    expect(await m.transfers()).toHaveLength(1);
  });

  it('moves only while the switch is on, and only for the owner (AC-5)', async () => {
    const m = await withOffer('Ánh');
    const guest = await planned('Bảo');
    await db.insert(workspaceMembers).values({
      workspaceId: m.workspaceId,
      userId: guest.userId,
      role: 'member',
    });

    await guest.agent
      .post(`${m.budget}/leftover`)
      .send({
        periodStart: m.periods[0]!.start,
        amount: '1000000',
        walletId: m.walletId,
        toWalletId: m.to.id,
      })
      .expect(403);
    await m.patch({ suggestLeftover: false }).expect(200);
    await m.move('1000000').expect(409);
    expect(await m.transfers()).toHaveLength(0);
  });
});
