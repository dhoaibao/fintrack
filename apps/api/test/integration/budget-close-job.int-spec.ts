import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import {
  budgetPeriod,
  budgetViewSchema,
  type BudgetMethod,
  type BudgetPeriod,
} from '@fintrack/shared';
import { Logger, type INestApplication } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import {
  budgetPeriodSnapshots,
  budgetStartDays,
} from '../../src/budget/budget.schema.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { GoalService } from '../../src/goal/goal.service.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import type { Db } from '../../src/database/types.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

const DAY_MS = 86_400_000;
const apiRoot = fileURLToPath(new URL('../../', import.meta.url));

/** The day in the workspace timezone, which is how the budget counts days. */
function localToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * A start day that opened the current period at least five days ago, so the
 * period before it is past its one day of grace on any day this runs.
 */
function startDayLongOpen(): number {
  return Math.min(Number(addDays(localToday(), -5).slice(8)), 28);
}

/** The period before `period` under the same start day. */
function periodBefore(period: BudgetPeriod, startDay: number): BudgetPeriod {
  return budgetPeriod(addDays(period.start, -1), startDay);
}

describe('budget period close job', () => {
  let app: INestApplication;
  let db: Db;
  let job: BudgetWriteService;
  const uniqueIp = createIpAllocator('198.51.100', 20);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    job = app.get(BudgetWriteService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(name: string) {
    const { agent } = await signUpAndSignIn({ app, db, name, ip: uniqueIp() });
    const list = await agent.get('/api/workspaces').expect(200);
    const workspaceId = list.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const wallets = await agent.get(`${base}/wallets`).expect(200);
    const walletId = wallets.body.wallets[0].id as string;
    const listed = await agent.get(`${base}/categories`).expect(200);
    const food = (
      listed.body.categories as { id: string; name: string }[]
    ).find((category) => category.name === 'Ăn uống')!.id;

    const expense = (date: string, amount = '250000') =>
      agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId,
          categoryId: food,
          occurredAt: `${date}T10:00:00+07:00`,
        })
        .expect(201);

    return { agent, workspaceId, base, budget: `${base}/budget`, expense };
  }

  /**
   * A plan whose first period lies `ended` periods before the open one. Setup
   * confirms the day that holds today, so the confirmation is moved back.
   */
  async function planWithEndedPeriods(
    name: string,
    ended: number,
    method: BudgetMethod = 'jars',
  ) {
    const m = await member(name);
    const startDay = startDayLongOpen();
    await m.agent
      .post(m.budget)
      .send({ method, income: '10000000', startDay })
      .expect(201);
    let period = budgetPeriod(localToday(), startDay);
    const periods: BudgetPeriod[] = [];
    for (let index = 0; index < ended; index += 1) {
      period = periodBefore(period, startDay);
      periods.unshift(period);
    }
    if (periods[0]) {
      await db
        .update(budgetStartDays)
        .set({ effectiveFrom: periods[0].start })
        .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    }
    return { ...m, startDay, periods };
  }

  function snapshotsOf(workspaceId: string) {
    return db
      .select()
      .from(budgetPeriodSnapshots)
      .where(eq(budgetPeriodSnapshots.workspaceId, workspaceId))
      .orderBy(asc(budgetPeriodSnapshots.periodStart));
  }

  async function viewOf(
    m: Awaited<ReturnType<typeof member>>,
    periodStart: string,
  ) {
    const response = await m.agent
      .get(m.budget)
      .query({ periodStart })
      .expect(200);
    return budgetViewSchema.parse(response.body);
  }

  /** A stored snapshot with its workspace's own ids replaced by names. */
  async function comparable(workspaceId: string) {
    const [row] = await snapshotsOf(workspaceId);
    const named = await db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.workspaceId, workspaceId));
    const names = new Map([
      ...named.map((item) => [item.id, `category:${item.name}`] as const),
      ...row!.snapshot.buckets.map(
        (bucket) => [bucket.id, `bucket:${bucket.key ?? bucket.name}`] as const,
      ),
    ]);
    let text = JSON.stringify(row!.snapshot);
    for (const [id, name] of names) text = text.replaceAll(id, name);
    const snapshot = JSON.parse(text) as {
      mapping: { categoryId: string }[];
    };
    snapshot.mapping.sort((a, b) => a.categoryId.localeCompare(b.categoryId));
    return {
      periodStart: row!.periodStart,
      periodEnd: row!.periodEnd,
      method: row!.method,
      income: row!.income,
      snapshot,
    };
  }

  it('freezes what a close by hand freezes, with no closer (S2-AC-4)', async () => {
    const byHand = await planWithEndedPeriods('Lan', 1);
    const byJob = await planWithEndedPeriods('Minh', 1);
    const [period] = byJob.periods;
    await byHand.expense(addDays(period!.start, 2));
    await byJob.expense(addDays(period!.start, 2));

    await byHand.agent
      .post(`${byHand.budget}/close`)
      .send({ periodStart: period!.start })
      .expect(200);
    expect(await job.closeDuePeriods(byJob.workspaceId)).toBe(1);

    const rows = await snapshotsOf(byJob.workspaceId);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.closedBy).toBeNull();
    expect((await snapshotsOf(byHand.workspaceId))[0]!.closedBy).not.toBeNull();
    expect(rows[0]!.snapshot.spentTotal).toBe('250000');
    expect(await comparable(byJob.workspaceId)).toEqual(
      await comparable(byHand.workspaceId),
    );
  });

  it('leaves a closed period alone (S2-AC-4)', async () => {
    const m = await planWithEndedPeriods('Nga', 1);
    const [period] = m.periods;
    await m.expense(addDays(period!.start, 2));
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);
    const rows = await snapshotsOf(m.workspaceId);
    const frozen = await viewOf(m, period!.start);

    await m.expense(addDays(period!.start, 3), '900000');
    expect(await job.closeDuePeriods(m.workspaceId)).toBe(0);
    await m.agent
      .post(`${m.budget}/close`)
      .send({ periodStart: period!.start })
      .expect(409);

    expect(await snapshotsOf(m.workspaceId)).toEqual(rows);
    expect(await viewOf(m, period!.start)).toEqual(frozen);
  });

  it('writes one snapshot when it races a close by hand (S2-AC-4)', async () => {
    for (const name of ['Oanh', 'Phúc', 'Quân']) {
      const m = await planWithEndedPeriods(name, 1);
      const [period] = m.periods;

      const [closedByJob, byHand] = await Promise.all([
        job.closeDuePeriods(m.workspaceId),
        m.agent
          .post(`${m.budget}/close`)
          .send({ periodStart: period!.start })
          .then((response) => response.status),
      ]);

      const rows = await snapshotsOf(m.workspaceId);
      expect(rows).toHaveLength(1);
      if (byHand === 200) {
        expect(closedByJob).toBe(0);
        expect(rows[0]!.closedBy).not.toBeNull();
      } else {
        expect(byHand).toBe(409);
        expect(closedByJob).toBe(1);
        expect(rows[0]!.closedBy).toBeNull();
      }
    }
  });

  it('writes one snapshot per period when two runs overlap (S2-AC-4)', async () => {
    const m = await planWithEndedPeriods('Sơn', 3);

    const counts = await Promise.all([
      job.closeDuePeriods(m.workspaceId),
      job.closeDuePeriods(m.workspaceId),
    ]);

    expect(counts[0]! + counts[1]!).toBe(3);
    expect(await snapshotsOf(m.workspaceId)).toHaveLength(3);
  });

  it('closes several periods oldest first, a bridging one too (S2-AC-5)', async () => {
    const m = await planWithEndedPeriods('Thảo', 1);
    const startDay = m.startDay;
    const [last] = m.periods;
    // Before the last period the plan counted from another day, and a bridging
    // period joins the two.
    const oldDay = startDay > 14 ? startDay - 10 : startDay + 10;
    const bridgingEnd = addDays(last!.start, -1);
    const bridging = {
      start: budgetPeriod(bridgingEnd, oldDay).start,
      end: bridgingEnd,
    };
    const first = periodBefore(bridging, oldDay);
    const [current] = await db
      .select()
      .from(budgetStartDays)
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    await db
      .update(budgetStartDays)
      .set({ startDay: oldDay, effectiveFrom: first.start })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    await db.insert(budgetStartDays).values({
      workspaceId: m.workspaceId,
      startDay,
      effectiveFrom: bridging.start,
      bridgingEnd: bridging.end,
      previousStartDay: oldDay,
      confirmedBy: current!.confirmedBy,
    });
    const change = () => m.agent.patch(m.budget).send({ income: '12000000' });
    await change().expect(409);

    expect(await job.closeDuePeriods(m.workspaceId)).toBe(3);

    const rows = await snapshotsOf(m.workspaceId);
    expect(
      rows.map((row) => ({ start: row.periodStart, end: row.periodEnd })),
    ).toEqual([first, bridging, last]);
    // Each close moves the plan's revision, so it records the order.
    const revisions = rows.map((row) => row.snapshot.revision);
    expect(revisions).toEqual([
      revisions[0],
      revisions[0]! + 1,
      revisions[0]! + 2,
    ]);
    await change().expect(200);
  });

  it('writes nothing without a plan or before the plan began', async () => {
    const without = await member('Uyên');
    const fresh = await planWithEndedPeriods('Vinh', 0);

    expect(await job.closeDuePeriods(without.workspaceId)).toBe(0);
    expect(await job.closeDuePeriods(fresh.workspaceId)).toBe(0);

    const found = await job.workspacesWithPlan();
    expect(found).toContain(fresh.workspaceId);
    expect(found).not.toContain(without.workspaceId);
    expect(await snapshotsOf(without.workspaceId)).toEqual([]);
    expect(await snapshotsOf(fresh.workspaceId)).toEqual([]);
  });

  it('freezes a zero-based draft as a draft', async () => {
    const m = await planWithEndedPeriods('Xuân', 1, 'zero_based');

    expect(await job.closeDuePeriods(m.workspaceId)).toBe(1);

    const [row] = await snapshotsOf(m.workspaceId);
    expect(row!.snapshot.status).toBe('draft');
    expect(row!.snapshot.unassigned).toBe('10000000');
  });

  it('goes on past a workspace that fails, and reports the run as failed', async () => {
    const pair = [
      await planWithEndedPeriods('Yến', 1),
      await planWithEndedPeriods('Đạt', 1),
    ].sort((a, b) => a.workspaceId.localeCompare(b.workspaceId));
    // The run takes workspaces in id order: the broken one comes first.
    const [broken, healthy] = pair as [(typeof pair)[0], (typeof pair)[0]];
    // run() uses no queue, so none is started.
    const run = new PlanningRunService(
      {} as QueueService,
      job,
      app.get(RecurringRuleService),
      app.get(GoalService),
      app.get(DebtService),
      app.get(NotificationCenterService),
    );
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const setTimezone = (timezone: string) =>
      db
        .update(workspaces)
        .set({ timezone })
        .where(eq(workspaces.id, broken.workspaceId));

    await setTimezone('Not/AZone');
    try {
      await expect(run.run()).rejects.toThrow(
        'The planning run failed for 1 workspace(s)',
      );

      expect(await snapshotsOf(healthy.workspaceId)).toHaveLength(1);
      expect(await snapshotsOf(broken.workspaceId)).toEqual([]);
      const lines = logged.mock.calls.map((call) => String(call[0]));
      // The broken calendar stops the close, and the notification check too.
      expect(lines).toEqual([
        expect.stringContaining('budget close failed'),
        expect.stringContaining('notification check failed'),
      ]);
      for (const line of lines) {
        expect(line).toContain(broken.workspaceId);
        // The database's message quotes the value; the log leaves it out.
        expect(line).not.toContain('Not/AZone');
      }
    } finally {
      await setTimezone('Asia/Ho_Chi_Minh');
      logged.mockRestore();
    }
  });

  it('closes a due period when the built worker starts (AC-7)', async () => {
    const m = await planWithEndedPeriods('Hương', 1);
    // The worker gets the database and nothing else: no sign-in, email or AI.
    const child = spawn(process.execPath, ['dist/worker.js'], {
      cwd: apiRoot,
      env: {
        PATH: process.env.PATH,
        DATABASE_URL: process.env.DATABASE_URL,
      },
    });
    let output = '';
    const collect = (chunk: Buffer) => {
      output += chunk.toString();
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const exited = once(child, 'exit');

    try {
      await expect
        .poll(async () => (await snapshotsOf(m.workspaceId)).length, {
          timeout: 20_000,
        })
        .toBe(1);
      const [row] = await snapshotsOf(m.workspaceId);
      expect(row!.closedBy).toBeNull();
      await expect
        .poll(() => output)
        .toContain('planning run scheduled every hour');
      child.kill('SIGINT');
      await exited;
      expect(output).toContain('pg-boss stopped');
    } finally {
      child.kill('SIGKILL');
    }
  });
});
