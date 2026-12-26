import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { addMonths, lastDayOf, monthOf } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { GoalService } from '../../src/goal/goal.service.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { createIpAllocator } from './support/auth-session.js';
import { localToday, recurringMember } from './support/recurring.js';

/** The parts of a budget view that these tests read, as they travel. */
interface RawView {
  plan: { method: string; revision: number } | null;
  period: { start: string; end: string };
  income: {
    total: string;
    provisionalFrom: string | null;
    transactions: {
      id: string;
      title: string | null;
      categoryId: string | null;
      day: string;
      amount: string;
      included: boolean;
    }[];
  };
  buckets: {
    id: string;
    key: string | null;
    name: string;
    limit: string;
    spent: string;
  }[];
  unmapped: { categoryId: string; spent: string }[];
  unassigned: string;
  spentTotal: string;
  setAside: string;
}

const drizzleDir = fileURLToPath(new URL('../../drizzle/', import.meta.url));

describe('the budget of a calendar month', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.31', 10);
  const thisMonth = () => monthOf(localToday());
  const lastMonth = () => addMonths(thisMonth(), -1);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  const rowsOf = async (query: SQL) =>
    (await db.execute(query)).rows as Record<string, unknown>[];

  async function member(name: string) {
    const m = await recurringMember(app, db, name, uniqueIp());
    const budget = `${m.base}/budget`;

    const body = (
      kind: 'income' | 'expense',
      amount: string,
      at: string,
      values: Record<string, unknown> = {},
    ) => ({
      kind,
      amount,
      walletId: m.walletId,
      categoryId: kind === 'income' ? m.salaryId : m.foodId,
      occurredAt: at.length === 10 ? `${at}T10:00:00+07:00` : at,
      ...values,
    });
    const entry = async (
      ...args: Parameters<typeof body>
    ): Promise<{ id: string }> =>
      (
        await m.agent
          .post(`${m.base}/transactions`)
          .send(body(...args))
          .expect(201)
      ).body;

    const view = async (month?: string): Promise<RawView> =>
      (
        await m.agent
          .get(budget)
          .query(month ? { month } : {})
          .expect(200)
      ).body;
    const setup = async (method: string): Promise<RawView> =>
      (await m.agent.post(budget).send({ method }).expect(201)).body;
    const tick = (id: string, included: boolean, month?: string) =>
      m.agent
        .put(`${budget}/income/${id}`)
        .query(month ? { month } : {})
        .send({ included });

    return { ...m, budget, body, entry, view, setup, tick };
  }

  type Member = Awaited<ReturnType<typeof member>>;

  /** What a plan of the earlier version left behind: day 25, never closed. */
  async function withOldPeriods(m: Member) {
    await db.execute(
      sql`update workspaces set month_start_day = 25 where id = ${m.workspaceId}`,
    );
    await db.execute(sql`
      insert into budget_start_days (workspace_id, start_day, effective_from, confirmed_by)
      values (${m.workspaceId}, 25, ${`${addMonths(thisMonth(), -3)}-25`}, ${m.userId})
    `);
  }

  const snapshotsOf = (workspaceId: string) =>
    rowsOf(
      sql`select period_start::text, income, snapshot from budget_period_snapshots where workspace_id = ${workspaceId}`,
    );

  const limitsOf = (view: RawView) => view.buckets.map((item) => item.limit);
  const total = (amounts: readonly string[]) =>
    amounts.reduce((sum, amount) => sum + BigInt(amount), 0n);

  it('covers the calendar month of any day, live, whatever was closed before (AC-1)', async () => {
    const m = await member('An');
    await m.setup('fifty_thirty_twenty');
    await withOldPeriods(m);
    const past = lastMonth();
    // A closed image of the earlier version, with figures that are no longer so.
    await db.execute(sql`
      insert into budget_period_snapshots (workspace_id, period_start, period_end, method, income, snapshot)
      values (${m.workspaceId}, ${`${addMonths(past, -1)}-25`}, ${`${past}-24`}, 'jars', 1, '{}'),
             (${m.workspaceId}, ${`${past}-01`}, ${lastDayOf(past)}, 'jars', 1, '{}')
    `);
    await m.entry('income', '9000000', `${past}-02`);
    await m.entry('expense', '100000', `${past}-01T00:00:00+07:00`);
    await m.entry('expense', '200000', `${lastDayOf(past)}T23:59:59+07:00`);
    await m.entry('expense', '400000', `${thisMonth()}-01T00:00:00+07:00`);

    const open = await m.view();
    expect(open.period).toEqual({
      start: `${thisMonth()}-01`,
      end: lastDayOf(thisMonth()),
    });
    expect(open.spentTotal).toBe('400000');
    expect(await m.view(thisMonth())).toEqual(open);

    const before = await m.view(past);
    expect(before.period).toEqual({
      start: `${past}-01`,
      end: lastDayOf(past),
    });
    expect(before.spentTotal).toBe('300000');
    expect(before.plan?.method).toBe('fifty_thirty_twenty');
    // Still live: a late entry of a month that ended is counted.
    await m.entry('expense', '50000', `${past}-15`);
    expect((await m.view(past)).spentTotal).toBe('350000');

    await m.agent
      .get(m.budget)
      .query({ month: addMonths(thisMonth(), 1) })
      .expect(400);
    for (const month of ['2026-13', '2026-1', 'nay']) {
      await m.agent.get(m.budget).query({ month }).expect(400);
    }

    await db.execute(
      sql`update workspaces set created_at = ${`${addMonths(past, -1)}-01T00:00:00+07:00`} where id = ${m.workspaceId}`,
    );
    const insights = await m.agent.get(`${m.base}/overview/insights`);
    expect(insights.status).toBe(200);
    expect(insights.body.trends.budget).toEqual([
      { start: `${addMonths(past, -1)}-01`, left: '0' },
      { start: `${past}-01`, left: '8650000' },
      { start: `${thisMonth()}-01`, left: '8600000' },
    ]);
  });

  it('sums the live ticked income of the month, and splits exactly that (AC-2)', async () => {
    const m = await member('Bình');
    const day = `${thisMonth()}-01`;
    const salary = await m.entry('income', '30000000', day, { title: 'Lương' });
    const refund = await m.entry('income', '2000000', day);

    const started = await m.setup('fifty_thirty_twenty');
    expect(started.income.total).toBe('32000000');
    expect(started.income.provisionalFrom).toBeNull();
    expect(limitsOf(started)).toEqual(['16000000', '9600000', '6400000']);
    expect(
      started.income.transactions.toSorted((a, b) =>
        a.amount > b.amount ? -1 : 1,
      ),
    ).toEqual([
      {
        id: salary.id,
        title: 'Lương',
        categoryId: m.salaryId,
        day,
        amount: '30000000',
        included: true,
      },
      {
        id: refund.id,
        title: null,
        categoryId: m.salaryId,
        day,
        amount: '2000000',
        included: true,
      },
    ]);

    const without = (await m.tick(refund.id, false).expect(200))
      .body as RawView;
    expect(without.income.total).toBe('30000000');
    expect(limitsOf(without)).toEqual(['15000000', '9000000', '6000000']);
    expect(
      without.income.transactions.find((item) => item.id === refund.id),
    ).toMatchObject({ included: false });
    // The same answer again changes nothing.
    expect((await m.tick(refund.id, false).expect(200)).body).toEqual(without);
    expect((await m.tick(refund.id, true).expect(200)).body.income.total).toBe(
      '32000000',
    );

    // A sum that no share divides evenly still adds up, to the đồng.
    const odd = await m.entry('income', '1', day);
    const uneven = await m.view();
    expect(uneven.income.total).toBe('32000001');
    expect(total(limitsOf(uneven))).toBe(32_000_001n);

    await m.tick(odd.id, false).expect(200);
    const path = `${m.base}/transactions/${odd.id}`;
    await m.agent.delete(path).expect(204);
    expect((await m.view()).income.transactions).toHaveLength(2);
    await m.agent.post(`${path}/undo`).expect(200);
    // It comes back as it was: unticked.
    expect((await m.view()).income).toMatchObject({ total: '32000000' });
    expect((await m.view()).income.transactions).toHaveLength(3);

    // A move takes it, and its tick, to the other month.
    await m.agent
      .put(`${m.base}/transactions/${salary.id}`)
      .send(m.body('income', '30000000', `${lastMonth()}-20`))
      .expect(200);
    expect((await m.view()).income.total).toBe('2000000');
    expect((await m.view(lastMonth())).income.total).toBe('30000000');
    await m.agent
      .put(path)
      .send(m.body('income', '7', `${lastMonth()}-20`))
      .expect(200);
    expect((await m.view(lastMonth())).income.total).toBe('30000000');
    await m.tick(odd.id, true, lastMonth()).expect(200);
    expect((await m.view(lastMonth())).income.total).toBe('30000007');
  });

  it('carries an income above the largest single amount (AC-2)', async () => {
    const m = await member('Cường');
    for (let index = 0; index < 2; index += 1) {
      await m.entry('income', '999999999999999', `${thisMonth()}-01`);
    }
    const view = await m.setup('jars');
    expect(view.income.total).toBe('1999999999999998');
    expect(total(limitsOf(view))).toBe(1_999_999_999_999_998n);
    const zero = await m.agent
      .patch(m.budget)
      .send({ method: 'zero_based' })
      .expect(200);
    expect(zero.body.unassigned).toBe('1999999999999998');
  });

  it('uses the month before as provisional until the first ticked income (AC-3)', async () => {
    const m = await member('Dung');
    await m.entry('income', '70000000', `${addMonths(lastMonth(), -1)}-28`);
    const empty = await m.setup('fifty_thirty_twenty');
    // One month back, and no further.
    expect(empty.income).toEqual({
      total: '0',
      provisionalFrom: null,
      transactions: [],
    });
    expect(limitsOf(empty)).toEqual(['0', '0', '0']);

    const salary = await m.entry('income', '30000000', `${lastMonth()}-28`);
    const other = await m.entry('income', '4000000', `${lastMonth()}-28`);
    await m.tick(other.id, false, lastMonth()).expect(200);
    const provisional = await m.view();
    expect(provisional.income).toEqual({
      total: '30000000',
      provisionalFrom: lastMonth(),
      transactions: [],
    });
    expect(limitsOf(provisional)).toEqual(['15000000', '9000000', '6000000']);

    const interest = await m.entry('income', '50000', `${thisMonth()}-01`);
    expect((await m.view()).income).toMatchObject({
      total: '50000',
      provisionalFrom: null,
    });
    expect(
      (await m.tick(interest.id, false).expect(200)).body.income,
    ).toMatchObject({
      total: '30000000',
      provisionalFrom: lastMonth(),
      transactions: [{ id: interest.id, included: false }],
    });

    await m.tick(salary.id, false, lastMonth()).expect(200);
    expect((await m.view()).income).toMatchObject({
      total: '0',
      provisionalFrom: null,
    });
  });

  it('takes a tick from the owner only, for a live income of the workspace (AC-4)', async () => {
    const owner = await member('Giang');
    const guest = await member('Hà');
    await db.execute(sql`
      insert into workspace_members (workspace_id, user_id, role)
      values (${owner.workspaceId}, ${guest.userId}, 'member')
    `);
    const day = `${thisMonth()}-01`;
    const income = await owner.entry('income', '5000000', day);
    const deleted = await owner.entry('income', '6000000', day);
    await owner.agent
      .delete(`${owner.base}/transactions/${deleted.id}`)
      .expect(204);
    const expense = await owner.entry('expense', '10000', day);
    const foreign = await guest.entry('income', '7000000', day);
    const written = () =>
      rowsOf(
        sql`select transaction_id from budget_income_exclusions where workspace_id in (${owner.workspaceId}, ${guest.workspaceId})`,
      );

    const read = await guest.agent.get(owner.budget).expect(200);
    expect(read.body.income.transactions).toHaveLength(1);
    await guest.agent
      .put(`${owner.budget}/income/${income.id}`)
      .send({ included: false })
      .expect(403);
    await owner.agent
      .put(`${guest.budget}/income/${foreign.id}`)
      .send({ included: false })
      .expect(403);
    for (const id of [
      foreign.id,
      deleted.id,
      expense.id,
      randomUUID(),
      'not-a-uuid',
    ]) {
      await owner.tick(id, false).expect(404);
      await owner.tick(id, true).expect(404);
    }
    await owner.tick(income.id, false, addMonths(thisMonth(), 1)).expect(400);
    await owner.agent
      .put(`${owner.budget}/income/${income.id}`)
      .send({})
      .expect(400);
    expect(await written()).toEqual([]);

    // The owner chooses before there is a plan.
    const chosen = (await owner.tick(income.id, false).expect(200))
      .body as RawView;
    expect(chosen.plan).toBeNull();
    expect(chosen.income).toMatchObject({
      total: '0',
      transactions: [{ id: income.id, included: false }],
    });
    expect(await written()).toEqual([{ transaction_id: income.id }]);
    await owner.tick(income.id, true).expect(200);
    expect(await written()).toEqual([]);
  });

  it('changes the plan in a new month with nothing to close (AC-5)', async () => {
    const m = await member('Khoa');
    const plan = await m.setup('jars');
    await withOldPeriods(m);
    await m.entry('income', '1000000', `${thisMonth()}-01`);
    await m.entry('expense', '300000', `${lastMonth()}-05`);

    const shares = plan.buckets.map((bucket, index) => ({
      bucketId: bucket.id,
      shareBps: [6000, 1500, 1000, 1000, 400, 100][index],
    }));
    const shared = await m.agent
      .put(`${m.budget}/shares`)
      .send({ shares })
      .expect(200);
    expect(shared.body.buckets[0].limit).toBe('600000');

    // A category write answers with the month it was made in.
    const enjoyment = plan.buckets.find((item) => item.key === 'enjoyment')!;
    const moved = await m.agent
      .put(`${m.budget}/mapping/${m.foodId}`)
      .query({ month: lastMonth() })
      .send({ bucketId: enjoyment.id })
      .expect(200);
    expect(moved.body.period.start).toBe(`${lastMonth()}-01`);
    expect(
      (moved.body as RawView).buckets.find((item) => item.id === enjoyment.id),
    ).toMatchObject({ spent: '300000' });
    await m.agent
      .put(`${m.budget}/mapping/${m.foodId}`)
      .query({ month: addMonths(thisMonth(), 1) })
      .send({ bucketId: null })
      .expect(400);
    expect((await m.view(lastMonth())).unmapped).toEqual([]);

    const zero = await m.agent
      .patch(m.budget)
      .send({ method: 'zero_based' })
      .expect(200);
    expect(zero.body.unassigned).toBe('1000000');
    const over = await m.agent
      .post(`${m.budget}/buckets`)
      .send({ name: 'Nhà cửa', limit: '1500000' })
      .expect(201);
    expect(over.body.unassigned).toBe('-500000');
    const [bucket] = (over.body as RawView).buckets;
    const less = await m.agent
      .patch(`${m.budget}/buckets/${bucket!.id}`)
      .send({ limit: '400000', expectedLimit: '1500000' })
      .expect(200);
    expect(less.body.unassigned).toBe('600000');

    // A draft of the earlier version changes its method like any other plan.
    await db.execute(
      sql`update budget_plans set status = 'draft' where workspace_id = ${m.workspaceId}`,
    );
    await m.agent.patch(m.budget).send({ method: 'jars' }).expect(200);
    expect(await snapshotsOf(m.workspaceId)).toEqual([]);
  });

  it('runs the planning jobs without a close or a split (AC-6)', async () => {
    const m = await member('Lan');
    await m.setup('jars');
    await withOldPeriods(m);
    // Both rules of the earlier version were on, and there is salary to split.
    await db.execute(sql`
      update budget_plans set split_on_payday = true, suggest_leftover = true
      where workspace_id = ${m.workspaceId}
    `);
    await m.entry('income', '10000000', `${thisMonth()}-01`);
    await m.entry('expense', '5000000', `${thisMonth()}-01`);
    const rule = await m.createRule();
    await db.execute(sql`
      update recurring_rules set starts_on = ${localToday()}, next_run_on = ${localToday()}
      where id = ${rule.id}
    `);
    await m.agent
      .post(`${m.base}/goals`)
      .send({
        kind: 'sinking',
        name: 'Du lịch',
        icon: 'plane',
        target: '900000000',
        deadline: addMonths(thisMonth(), 24),
        newWallet: { name: 'Để dành', type: 'bank', openingBalance: '0' },
        auto: { enabled: true, amount: '500000', day: 1, walletId: m.walletId },
      })
      .expect(201);
    await db.execute(sql`
      update goals set next_contribution_on = ${`${thisMonth()}-01`}
      where workspace_id = ${m.workspaceId}
    `);
    const planRow = () =>
      rowsOf(
        sql`select * from budget_plans where workspace_id = ${m.workspaceId}`,
      );
    const before = await planRow();

    // run() uses no queue, so none is started.
    const run = new PlanningRunService(
      {} as QueueService,
      app.get(BudgetWriteService),
      app.get(RecurringRuleService),
      app.get(GoalService),
      app.get(DebtService),
      app.get(NotificationCenterService),
    );
    await run.run();
    await run.run();

    expect(
      await rowsOf(
        sql`select 1 as made from transactions where recurring_rule_id = ${rule.id}`,
      ),
    ).toHaveLength(1);
    expect(
      await rowsOf(
        sql`select 1 as made from goal_contributions where workspace_id = ${m.workspaceId}`,
      ),
    ).toHaveLength(1);
    const alerts = await m.agent.get(`${m.base}/notifications`).expect(200);
    expect(
      (alerts.body.notifications as { payload: unknown }[]).map(
        (item) => item.payload,
      ),
    ).toEqual([
      expect.objectContaining({
        type: 'jar_alert',
        bucketName: 'Thiết yếu',
        periodStart: `${thisMonth()}-01`,
        periodEnd: lastDayOf(thisMonth()),
        limit: '5500000',
      }),
    ]);
    expect(await snapshotsOf(m.workspaceId)).toEqual([]);
    expect(await planRow()).toEqual(before);

    await m.agent.get(`${m.budget}/automation`).expect(404);
    await m.agent
      .patch(`${m.budget}/automation`)
      .send({ splitOnPayday: true })
      .expect(404);
    await m.agent
      .post(`${m.budget}/start-day`)
      .send({ startDay: 5 })
      .expect(404);
    await m.agent
      .post(`${m.budget}/close`)
      .send({ periodStart: `${lastMonth()}-01` })
      .expect(404);
    await m.agent
      .post(`${m.budget}/leftover`)
      .send({
        periodStart: `${lastMonth()}-01`,
        amount: '1',
        walletId: m.walletId,
        toWalletId: randomUUID(),
      })
      .expect(404);
  });

  it('is added by a migration that creates its table and no more (AC-7)', async () => {
    const files = (await readdir(drizzleDir)).filter((name) =>
      name.endsWith('.sql'),
    );
    const texts = await Promise.all(
      files.map((name) => readFile(`${drizzleDir}${name}`, 'utf8')),
    );
    const adding = texts.filter((text) =>
      text.includes('"budget_income_exclusions"'),
    );
    expect(adding).toHaveLength(1);
    for (const statement of adding[0]!.split('--> statement-breakpoint')) {
      expect(statement.trim()).toMatch(
        /^(CREATE TABLE|ALTER TABLE|CREATE INDEX "\w+" ON) "budget_income_exclusions" /,
      );
      expect(statement).not.toMatch(/\bDROP\b/i);
    }
  });
});
