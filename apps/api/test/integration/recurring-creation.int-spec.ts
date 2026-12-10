import {
  budgetPeriod,
  recurringRuleListSchema,
  transactionListSchema,
  type RecurringRule,
} from '@fintrack/shared';
import { Logger, type INestApplication } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import {
  budgetPeriodSnapshots,
  budgetStartDays,
} from '../../src/budget/budget.schema.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { GoalService } from '../../src/goal/goal.service.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { recurringRules } from '../../src/transaction/recurring-rule.schema.js';
import {
  CATCH_UP_LIMIT,
  RecurringRuleService,
} from '../../src/transaction/recurring-rule.service.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { TransactionService } from '../../src/transaction/transaction.service.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

describe('recurring creation job', () => {
  let app: INestApplication;
  let db: Db;
  let rules: RecurringRuleService;
  let budget: BudgetWriteService;
  let planningRun: PlanningRunService;
  const uniqueIp = createIpAllocator('198.18.2', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    rules = app.get(RecurringRuleService);
    budget = app.get(BudgetWriteService);
    // run() uses no queue, so none is started.
    planningRun = new PlanningRunService(
      {} as QueueService,
      budget,
      rules,
      app.get(GoalService),
      app.get(DebtService),
      app.get(NotificationCenterService),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const member = (name: string) => recurringMember(app, db, name, uniqueIp());
  type Member = Awaited<ReturnType<typeof member>>;

  /**
   * A rule that has owed its dates since `since`. The API refuses a start in the
   * past, so the test moves the stored rule back, as missed runs would leave it.
   */
  async function ruleOwingSince(
    m: Member,
    since: string,
    values: Record<string, unknown> = {},
  ): Promise<RecurringRule> {
    const rule = await m.createRule(values);
    await db
      .update(recurringRules)
      .set({ startsOn: since, nextRunOn: since })
      .where(eq(recurringRules.id, rule.id));
    return rule;
  }

  const rowsOf = (workspaceId: string) =>
    db
      .select()
      .from(transactions)
      .where(eq(transactions.workspaceId, workspaceId))
      .orderBy(asc(transactions.recurringOn));

  async function datesOf(workspaceId: string) {
    return (await rowsOf(workspaceId)).map((row) => row.recurringOn);
  }

  const ruleRow = async (ruleId: string) =>
    (
      await db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, ruleId))
    )[0]!;

  const daysThroughToday = (since: string) => {
    const dates: string[] = [];
    for (let day = since; day <= localToday(); day = addDays(day, 1)) {
      dates.push(day);
    }
    return dates;
  };

  it('creates each date once at 00:00, also when it runs again (AC-1)', async () => {
    const m = await member('An');
    const since = addDays(localToday(), -3);
    const rule = await ruleOwingSince(m, since, {
      title: 'Cà phê',
      note: 'Sáng',
    });

    expect((await rules.createDue(m.workspaceId)).created).toBe(4);
    expect((await rules.createDue(m.workspaceId)).created).toBe(0);

    const rows = await rowsOf(m.workspaceId);
    expect(rows.map((row) => row.recurringOn)).toEqual(daysThroughToday(since));
    expect(rows[0]).toMatchObject({
      kind: 'expense',
      amount: 45_000n,
      walletId: m.walletId,
      categoryId: m.foodId,
      title: 'Cà phê',
      note: 'Sáng',
      source: 'recurring',
      recurringRuleId: rule.id,
    });
    // 00:00 in Asia/Ho_Chi_Minh is 17:00 UTC of the day before.
    expect(rows[0]!.occurredAt.toISOString()).toBe(
      `${addDays(since, -1)}T17:00:00.000Z`,
    );
    expect((await ruleRow(rule.id)).nextRunOn).toBe(addDays(localToday(), 1));

    const listed = await m.agent.get(`${m.base}/transactions`).expect(200);
    expect(
      transactionListSchema
        .parse(listed.body)
        .days.flatMap((day) => day.transactions.map((tx) => tx.source)),
    ).toEqual(['recurring', 'recurring', 'recurring', 'recurring']);
  });

  it("still creates the dates of a disabled user's rule (ADR-087)", async () => {
    const m = await member('Vui');
    const since = addDays(localToday(), -1);
    await ruleOwingSince(m, since);
    await db.update(users).set({ banned: true }).where(eq(users.id, m.userId));

    expect((await rules.createDue(m.workspaceId)).created).toBe(2);
  });

  it('creates each date once when two runs overlap (AC-1)', async () => {
    const m = await member('Bình');
    const since = addDays(localToday(), -9);
    await ruleOwingSince(m, since);

    const [first, second] = await Promise.all([
      rules.createDue(m.workspaceId),
      rules.createDue(m.workspaceId),
    ]);

    expect(first.failures.concat(second.failures)).toEqual([]);
    expect(first.created + second.created).toBe(10);
    expect(await datesOf(m.workspaceId)).toEqual(daysThroughToday(since));
  });

  it('catches up over several runs, at most 100 dates each (AC-2)', async () => {
    const m = await member('Chi');
    const since = addDays(localToday(), -119);
    await ruleOwingSince(m, since);

    expect(CATCH_UP_LIMIT).toBe(100);
    expect((await rules.createDue(m.workspaceId)).created).toBe(100);
    expect((await rules.createDue(m.workspaceId)).created).toBe(20);
    expect(await datesOf(m.workspaceId)).toEqual(daysThroughToday(since));
  });

  it('applies the limit to each rule on its own (AC-2)', async () => {
    const m = await member('Dung');
    await ruleOwingSince(m, addDays(localToday(), -4));
    await ruleOwingSince(m, addDays(localToday(), -4));

    expect((await rules.createDue(m.workspaceId, 3)).created).toBe(6);
    expect((await rules.createDue(m.workspaceId, 3)).created).toBe(4);
    expect((await rules.createDue(m.workspaceId, 3)).created).toBe(0);
  });

  it('never creates a deleted date again (AC-2)', async () => {
    const m = await member('Giang');
    const rule = await m.createRule();
    await rules.createDue(m.workspaceId);
    const [created] = await rowsOf(m.workspaceId);
    await m.agent.delete(`${m.base}/transactions/${created!.id}`).expect(204);

    // Both ways point the rule at today again.
    await m.agent.post(`${m.rules}/${rule.id}/pause`).expect(200);
    await m.agent.post(`${m.rules}/${rule.id}/resume`).expect(200);
    expect((await ruleRow(rule.id)).nextRunOn).toBe(localToday());
    expect((await rules.createDue(m.workspaceId)).created).toBe(0);

    const rows = await rowsOf(m.workspaceId);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.deletedAt).not.toBeNull();
    // The rule has moved on past it.
    expect((await ruleRow(rule.id)).nextRunOn).toBe(addDays(localToday(), 1));
  });

  it('skips the dates that passed while a rule was paused (AC-2)', async () => {
    const m = await member('Hà');
    const rule = await ruleOwingSince(m, addDays(localToday(), -5));
    await m.agent.post(`${m.rules}/${rule.id}/pause`).expect(200);
    expect((await rules.createDue(m.workspaceId)).created).toBe(0);

    await m.agent.post(`${m.rules}/${rule.id}/resume`).expect(200);
    await rules.createDue(m.workspaceId);

    expect(await datesOf(m.workspaceId)).toEqual([localToday()]);
  });

  it('creates nothing for a deleted or a future rule', async () => {
    const m = await member('Hương');
    const deleted = await ruleOwingSince(m, addDays(localToday(), -2));
    await m.agent.delete(`${m.rules}/${deleted.id}`).expect(204);
    await m.createRule({ startsOn: addDays(localToday(), 1) });

    expect(await rules.createDue(m.workspaceId)).toMatchObject({
      created: 0,
      failures: [],
    });
    expect(await rowsOf(m.workspaceId)).toEqual([]);
  });

  it('creates for a workspace with no budget plan in the planning run', async () => {
    const m = await member('Khoa');
    await ruleOwingSince(m, addDays(localToday(), -1));
    expect(await budget.workspacesWithPlan()).not.toContain(m.workspaceId);
    expect(await rules.workspacesWithDueRules()).toContain(m.workspaceId);

    await planningRun.run();

    expect(await rowsOf(m.workspaceId)).toHaveLength(2);
  });

  it.each(['category', 'wallet'] as const)(
    'pauses a rule whose %s stopped being valid, and does not retry it (AC-7)',
    async (reference) => {
      const m = await member(`Lan ${reference}`);
      const rule = await ruleOwingSince(m, addDays(localToday(), -2));
      const transactionService = app.get(TransactionService);
      // No route changes a category, and a foreign key keeps a wallet in
      // place, so only the check's own answer can name the wallet.
      const spy =
        reference === 'wallet'
          ? vi
              .spyOn(transactionService, 'findInvalidReference')
              .mockResolvedValue({ field: 'walletId', message: 'gone' })
          : null;
      if (reference === 'category') {
        await db
          .update(categories)
          .set({ kind: 'income' })
          .where(eq(categories.id, m.foodId));
      }

      try {
        expect(await rules.createDue(m.workspaceId)).toEqual({
          created: 0,
          pausedRuleIds: [rule.id],
          failures: [],
        });
        expect(await rules.createDue(m.workspaceId)).toEqual({
          created: 0,
          pausedRuleIds: [],
          failures: [],
        });
      } finally {
        spy?.mockRestore();
      }

      expect(await rowsOf(m.workspaceId)).toEqual([]);
      const listed = await m.agent.get(m.rules).expect(200);
      expect(recurringRuleListSchema.parse(listed.body).rules[0]).toMatchObject(
        {
          status: 'paused',
          pauseReason: `${reference}_invalid`,
        },
      );
    },
  );

  /**
   * A plan with one period that is past its grace. The start day opened the
   * current period at least five days ago, whatever day the test runs.
   */
  async function planWithEndedPeriod(m: Member) {
    const startDay = Math.min(Number(addDays(localToday(), -5).slice(8)), 28);
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'jars', income: '10000000', startDay })
      .expect(201);
    const open = budgetPeriod(localToday(), startDay);
    const ended = budgetPeriod(addDays(open.start, -1), startDay);
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: ended.start })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    return ended;
  }

  const snapshotsOf = (workspaceId: string) =>
    db
      .select()
      .from(budgetPeriodSnapshots)
      .where(eq(budgetPeriodSnapshots.workspaceId, workspaceId));

  it('leaves a period open while a rule still owes a date in it (AC-6)', async () => {
    const m = await member('Minh');
    const period = await planWithEndedPeriod(m);
    // Owed: the last two days of the period.
    await ruleOwingSince(m, addDays(period.end, -1), {
      rrule: 'FREQ=DAILY',
    });

    expect(await budget.closeDuePeriods(m.workspaceId)).toBe(0);
    // One of the two is created, and the other is still owed.
    await rules.createDue(m.workspaceId, 1);
    expect(await budget.closeDuePeriods(m.workspaceId)).toBe(0);
    await rules.createDue(m.workspaceId, 1);

    expect(await budget.closeDuePeriods(m.workspaceId)).toBe(1);
    const [snapshot] = await snapshotsOf(m.workspaceId);
    expect(snapshot!.snapshot.spentTotal).toBe('90000');
  });

  it('creates before it closes within one planning run (AC-6)', async () => {
    const m = await member('Nga');
    const period = await planWithEndedPeriod(m);
    await ruleOwingSince(m, addDays(period.end, -2));

    await planningRun.run();

    const [snapshot] = await snapshotsOf(m.workspaceId);
    expect(snapshot!.snapshot.spentTotal).toBe('135000');
  });

  it('does not wait for a paused rule, nor hold a close by hand (AC-6)', async () => {
    const paused = await member('Oanh');
    const pausedPeriod = await planWithEndedPeriod(paused);
    const rule = await ruleOwingSince(paused, pausedPeriod.end);
    await paused.agent.post(`${paused.rules}/${rule.id}/pause`).expect(200);
    expect(await budget.closeDuePeriods(paused.workspaceId)).toBe(1);

    const byHand = await member('Phúc');
    const period = await planWithEndedPeriod(byHand);
    await ruleOwingSince(byHand, period.end);
    await byHand.agent
      .post(`${byHand.base}/budget/close`)
      .send({ periodStart: period.start })
      .expect(200);
    const frozen = await snapshotsOf(byHand.workspaceId);

    // A date created afterwards is a late entry.
    await rules.createDue(byHand.workspaceId);
    expect(await snapshotsOf(byHand.workspaceId)).toEqual(frozen);
  });

  it('goes on past a rule that fails, and keeps its period open', async () => {
    const m = await member('Quân');
    const period = await planWithEndedPeriod(m);
    const failing = await ruleOwingSince(m, period.end, { title: 'Hỏng' });
    const healthy = await ruleOwingSince(m, addDays(localToday(), -1));
    const transactionService = app.get(TransactionService);
    const create = transactionService.createRecurring.bind(transactionService);
    const spy = vi
      .spyOn(transactionService, 'createRecurring')
      .mockImplementation((tx, workspaceId, due, template) => {
        if (due.ruleId === failing.id) {
          throw new Error('insert of 45000 failed');
        }
        return create(tx, workspaceId, due, template);
      });
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    try {
      await expect(planningRun.run()).rejects.toThrow(
        'The planning run failed for 1 workspace(s)',
      );

      const lines = logged.mock.calls.map((call) => String(call[0]));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(failing.id);
      expect(lines[0]).toContain(m.workspaceId);
      expect(lines[0]).not.toContain('45000');
    } finally {
      spy.mockRestore();
      logged.mockRestore();
    }

    expect(
      (await rowsOf(m.workspaceId)).map((row) => row.recurringRuleId),
    ).toEqual([healthy.id, healthy.id]);
    expect(await ruleRow(failing.id)).toMatchObject({
      nextRunOn: period.end,
      pausedAt: null,
    });
    expect(await snapshotsOf(m.workspaceId)).toEqual([]);

    // The next run catches up and then closes.
    await planningRun.run();
    expect(await snapshotsOf(m.workspaceId)).toHaveLength(1);
  });

  // What a rule made from a transaction asks for (ADR-064).
  it('creates nothing today for a monthly rule on today that starts tomorrow', async () => {
    const m = await member('Mai');
    const today = localToday();
    // Not every month has a day after the 28th.
    const day = Math.min(Number(today.slice(8)), 28);
    const rule = await m.createRule({
      rrule: `FREQ=MONTHLY;BYMONTHDAY=${day}`,
      startsOn: addDays(today, 1),
    });

    expect((await rules.createDue(m.workspaceId)).created).toBe(0);

    expect(await rowsOf(m.workspaceId)).toEqual([]);
    const [year, month] = today.split('-').map(Number) as [number, number];
    // Month `month + 1`, counted from zero, is the next one.
    const next = new Date(Date.UTC(year, month, day))
      .toISOString()
      .slice(0, 10);
    expect((await ruleRow(rule.id)).nextRunOn).toBe(next);
  });
});
