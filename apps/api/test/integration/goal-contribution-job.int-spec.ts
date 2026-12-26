import {
  addMonths,
  followingContributionOn,
  goalsViewSchema,
  monthOf,
  type Goal,
} from '@fintrack/shared';
import { Logger, type INestApplication } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { goalContributions, goals } from '../../src/goal/goal.schema.js';
import {
  CONTRIBUTION_CATCH_UP_LIMIT,
  GoalService,
} from '../../src/goal/goal.service.js';
import { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { TransactionService } from '../../src/transaction/transaction.service.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

describe('goal contribution job', () => {
  let app: INestApplication;
  let db: Db;
  let service: GoalService;
  const uniqueIp = createIpAllocator('198.18.4', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    service = app.get(GoalService);
  });

  afterAll(async () => {
    await app.close();
  });

  /** A date of day 5, `months` months before the current month. */
  const fifthOf = (months: number) =>
    `${addMonths(monthOf(localToday()), -months)}-05`;

  /** The dates of day 5 from `since` through today. */
  function dueThroughToday(since: string): string[] {
    const dates: string[] = [];
    for (
      let date = since;
      date <= localToday();
      date = followingContributionOn(date)
    ) {
      dates.push(date);
    }
    return dates;
  }

  async function member(name: string) {
    const m = await recurringMember(app, db, name, uniqueIp());
    const goalsPath = `${m.base}/goals`;

    async function createGoal(
      values: Record<string, unknown> = {},
    ): Promise<Goal> {
      const response = await m.agent.post(goalsPath).send({
        kind: 'sinking',
        name: `Mục tiêu ${Math.random()}`,
        icon: 'gift',
        target: '900000000',
        deadline: addMonths(monthOf(localToday()), 24),
        newWallet: { name: 'Để dành', type: 'bank', openingBalance: '0' },
        auto: { enabled: true, amount: '500000', day: 5, walletId: m.walletId },
        ...values,
      });
      if (response.status !== 201) {
        throw new Error(`No goal: ${JSON.stringify(response.body)}`);
      }
      const view = goalsViewSchema.parse(response.body);
      return values.kind === 'emergency' ? view.emergency! : view.goals.at(-1)!;
    }

    return { ...m, goalsPath, createGoal };
  }

  /** A goal that has owed since `date`, as missed runs would leave it. */
  const owingSince = (goalId: string, date: string) =>
    db
      .update(goals)
      .set({ nextContributionOn: date })
      .where(eq(goals.id, goalId));

  const goalRow = async (goalId: string) =>
    (await db.select().from(goals).where(eq(goals.id, goalId)))[0]!;

  const contributionsOf = (goalId: string) =>
    db
      .select({
        dueOn: goalContributions.dueOn,
        amount: transactions.amount,
        source: transactions.source,
        kind: transactions.kind,
        walletId: transactions.walletId,
        toWalletId: transactions.toWalletId,
        occurredAt: transactions.occurredAt,
        transactionId: transactions.id,
      })
      .from(goalContributions)
      .innerJoin(
        transactions,
        eq(transactions.id, goalContributions.transactionId),
      )
      .where(eq(goalContributions.goalId, goalId))
      .orderBy(asc(goalContributions.dueOn));

  const liveTransfers = (workspaceId: string) =>
    db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, workspaceId),
          eq(transactions.source, 'transfer'),
          isNull(transactions.deletedAt),
        ),
      );

  it("still contributes to a disabled user's goal (ADR-087)", async () => {
    const m = await member('Vinh');
    const goal = await m.createGoal();
    const since = fifthOf(1);
    await owingSince(goal.id, since);
    await db.update(users).set({ banned: true }).where(eq(users.id, m.userId));

    expect(await service.contributeDue(m.workspaceId)).toEqual({
      created: dueThroughToday(since).length,
      failures: [],
    });
  });

  it('makes each missed date once, at 00:00, also when run again (AC-7)', async () => {
    const m = await member('An');
    const goal = await m.createGoal();
    const since = fifthOf(3);
    await owingSince(goal.id, since);
    const expected = dueThroughToday(since);

    expect(await service.contributeDue(m.workspaceId)).toEqual({
      created: expected.length,
      failures: [],
    });
    expect((await service.contributeDue(m.workspaceId)).created).toBe(0);

    const rows = await contributionsOf(goal.id);
    expect(rows.map((row) => row.dueOn)).toEqual(expected);
    expect(rows[0]).toMatchObject({
      kind: 'transfer',
      source: 'transfer',
      amount: 500_000n,
      walletId: m.walletId,
      toWalletId: goal.walletId,
    });
    // 00:00 in Asia/Ho_Chi_Minh is 17:00 UTC of the day before.
    expect(rows[0]!.occurredAt.toISOString()).toBe(
      `${addDays(since, -1)}T17:00:00.000Z`,
    );
    expect((await goalRow(goal.id)).nextContributionOn).toBe(
      followingContributionOn(expected.at(-1)!),
    );
    const view = goalsViewSchema.parse(
      (await m.agent.get(m.goalsPath).expect(200)).body,
    );
    expect(view.recent.every((item) => item.kind === 'auto')).toBe(true);
    expect(view.goals[0]!.saved).toBe(500_000n * BigInt(expected.length));
  });

  it('makes each date once when two runs overlap (AC-7)', async () => {
    const m = await member('Bình');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(6));
    const expected = dueThroughToday(fifthOf(6));

    const [first, second] = await Promise.all([
      service.contributeDue(m.workspaceId),
      service.contributeDue(m.workspaceId),
    ]);

    expect(first.failures.concat(second.failures)).toEqual([]);
    expect(first.created + second.created).toBe(expected.length);
    expect(await liveTransfers(m.workspaceId)).toHaveLength(expected.length);
  });

  it('handles at most 12 dates of a goal in a run (AC-7)', async () => {
    const m = await member('Chi');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(15));
    const expected = dueThroughToday(fifthOf(15)).length;

    expect(CONTRIBUTION_CATCH_UP_LIMIT).toBe(12);
    expect((await service.contributeDue(m.workspaceId)).created).toBe(12);
    expect((await service.contributeDue(m.workspaceId)).created).toBe(
      expected - 12,
    );
  });

  it('makes nothing while off, and skips what passed when turned on (AC-7)', async () => {
    const m = await member('Dung');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(4));
    const path = `${m.goalsPath}/${goal.id}`;
    const auto = {
      enabled: false,
      amount: '500000',
      day: 5,
      walletId: m.walletId,
    };

    await m.agent.patch(path).send({ auto }).expect(200);
    expect((await goalRow(goal.id)).nextContributionOn).toBeNull();
    expect((await service.contributeDue(m.workspaceId)).created).toBe(0);

    await m.agent
      .patch(path)
      .send({ auto: { ...auto, enabled: true } })
      .expect(200);
    const next = (await goalRow(goal.id)).nextContributionOn!;
    expect(next >= localToday()).toBe(true);
    expect(next.slice(8)).toBe('05');
    expect(await liveTransfers(m.workspaceId)).toHaveLength(0);
  });

  it('keeps owed dates when only the amount changes (AC-7)', async () => {
    const m = await member('Giang');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(2));

    await m.agent
      .patch(`${m.goalsPath}/${goal.id}`)
      .send({
        auto: {
          enabled: true,
          amount: '700000',
          day: 5,
          walletId: m.walletId,
        },
      })
      .expect(200);

    expect((await goalRow(goal.id)).nextContributionOn).toBe(fifthOf(2));
  });

  it('never makes two in a month, and never one that was deleted (AC-7)', async () => {
    const m = await member('Hà');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(1));
    await service.contributeDue(m.workspaceId);
    const rows = await contributionsOf(goal.id);
    const last = rows.at(-1)!;

    await m.agent
      .delete(`${m.base}/transactions/${last.transactionId}`)
      .expect(204);
    // As if the move to the next date had not happened.
    await owingSince(goal.id, last.dueOn);
    expect((await service.contributeDue(m.workspaceId)).created).toBe(0);
    expect(await contributionsOf(goal.id)).toHaveLength(rows.length);
    expect(await liveTransfers(m.workspaceId)).toHaveLength(rows.length - 1);

    // Moving the day does not add a second one in the month that has one.
    await m.agent
      .patch(`${m.goalsPath}/${goal.id}`)
      .send({
        auto: {
          enabled: true,
          amount: '500000',
          day: 28,
          walletId: m.walletId,
        },
      })
      .expect(200);
    const next = (await goalRow(goal.id)).nextContributionOn!;
    expect(monthOf(next) > monthOf(last.dueOn)).toBe(true);
  });

  it('passes a reached goal, and keeps filling the fund (AC-7)', async () => {
    const m = await member('Khoa');
    const reached = await m.createGoal({
      target: '1000000',
      newWallet: { name: 'Đủ', type: 'bank', openingBalance: '600000' },
    });
    const fund = await m.createGoal({
      kind: 'emergency',
      months: 1,
      name: undefined,
      icon: undefined,
      target: undefined,
      deadline: undefined,
      newWallet: { name: 'Quỹ', type: 'bank', openingBalance: '999000000' },
    });
    await owingSince(reached.id, fifthOf(3));
    await owingSince(fund.id, fifthOf(3));
    const dates = dueThroughToday(fifthOf(3));

    await service.contributeDue(m.workspaceId);

    // One contribution reaches the goal; the later dates pass.
    expect(await contributionsOf(reached.id)).toHaveLength(1);
    expect((await goalRow(reached.id)).nextContributionOn).toBe(
      followingContributionOn(dates.at(-1)!),
    );
    expect(await contributionsOf(fund.id)).toHaveLength(dates.length);
  });

  it('goes on past a goal that fails and leaves it owing (AC-8)', async () => {
    const m = await member('Lan');
    const broken = await m.createGoal();
    const healthy = await m.createGoal();
    await owingSince(broken.id, fifthOf(1));
    await owingSince(healthy.id, fifthOf(1));
    const transactionService = app.get(TransactionService);
    const real = transactionService.createGoalTransfer.bind(transactionService);
    const spy = vi
      .spyOn(transactionService, 'createGoalTransfer')
      .mockImplementation(async (tx, workspaceId, transfer, due) => {
        if (transfer.toWalletId === broken.walletId) {
          throw new Error('refused 500000');
        }
        return real(tx, workspaceId, transfer, due);
      });
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    try {
      // run() uses no queue, so none is started.
      const run = new PlanningRunService(
        {} as QueueService,
        app.get(BudgetWriteService),
        app.get(RecurringRuleService),
        service,
        app.get(DebtService),
        app.get(NotificationCenterService),
      );
      await expect(run.run()).rejects.toThrow(
        'The planning run failed for 1 workspace(s)',
      );

      expect(await contributionsOf(healthy.id)).toHaveLength(
        dueThroughToday(fifthOf(1)).length,
      );
      expect(await contributionsOf(broken.id)).toHaveLength(0);
      expect((await goalRow(broken.id)).nextContributionOn).toBe(fifthOf(1));
      const lines = logged.mock.calls.map((call) => String(call[0]));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(broken.id);
      expect(lines[0]).toContain(m.workspaceId);
      // Neither the message nor an amount reaches the log.
      expect(lines[0]).not.toContain('refused');
      expect(lines[0]).not.toContain('500000');
    } finally {
      spy.mockRestore();
      logged.mockRestore();
      // The broken goal must not fail the later runs of this file.
      await db
        .update(goals)
        .set({ nextContributionOn: null })
        .where(eq(goals.id, broken.id));
    }
  });

  it('finds the workspace and works in order: rules, goals, notifications (AC-8)', async () => {
    const m = await member('Minh');
    const goal = await m.createGoal();
    await owingSince(goal.id, fifthOf(1));
    expect(await service.workspacesWithDueContributions()).toContain(
      m.workspaceId,
    );
    const center = app.get(NotificationCenterService);
    const rules = app.get(RecurringRuleService);
    const steps: string[] = [];
    const record = <T>(name: string, workspaceId: string, value: T) => {
      if (workspaceId === m.workspaceId) steps.push(name);
      return value;
    };
    const createDue = rules.createDue.bind(rules);
    const contributeDue = service.contributeDue.bind(service);
    const check = center.checkWorkspace.bind(center);
    const spies = [
      vi
        .spyOn(rules, 'createDue')
        .mockImplementation((id) => record('rules', id, createDue(id))),
      vi
        .spyOn(service, 'contributeDue')
        .mockImplementation((id) => record('goals', id, contributeDue(id))),
      vi
        .spyOn(center, 'checkWorkspace')
        .mockImplementation((id) => record('notifications', id, check(id))),
    ];

    try {
      await new PlanningRunService(
        {} as QueueService,
        app.get(BudgetWriteService),
        rules,
        service,
        app.get(DebtService),
        center,
      ).run();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }

    expect(steps).toEqual(['rules', 'goals', 'notifications']);
    expect(await contributionsOf(goal.id)).toHaveLength(
      dueThroughToday(fifthOf(1)).length,
    );
  });
});
