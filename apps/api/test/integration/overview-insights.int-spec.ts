import {
  addMonths,
  apiErrorSchema,
  budgetPeriod,
  budgetViewSchema,
  debtsViewSchema,
  monthOf,
  overviewInsightsSchema,
  overviewSchema,
  previousSpan,
  type OverviewInsights,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { budgetStartDays } from '../../src/budget/budget.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { debts } from '../../src/debt/debt.schema.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import {
  workspaceMembers,
  workspaces,
} from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

const TODAY = localToday();
const MONTH = monthOf(TODAY);
const MAX = '999999999999999';

/** Noon of a day on the workspace's clock. */
const noon = (day: string) => `${day}T12:00:00+07:00`;

describe('the overview insights', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.7', 10);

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
    const listed = await m.agent.get(`${m.base}/categories`).expect(200);
    const categories = listed.body.categories as {
      id: string;
      name: string;
      parentId: string | null;
    }[];
    const categoryId = (label: string) =>
      categories.find((each) => each.name === label)!.id;

    const entry = (
      kind: 'income' | 'expense',
      amount: string,
      category: string,
      day = TODAY,
      walletId = m.walletId,
    ) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind,
          amount,
          walletId,
          categoryId: categoryId(category),
          occurredAt: noon(day),
        })
        .expect(201);

    /** Moves the workspace's first day back, as if it began then. */
    const startedOn = (day: string) =>
      db
        .update(workspaces)
        .set({ createdAt: new Date(noon(day)) })
        .where(eq(workspaces.id, m.workspaceId));

    async function insights(): Promise<OverviewInsights> {
      const response = await m.agent
        .get(`${m.base}/overview/insights`)
        .expect(200);
      return overviewInsightsSchema.parse(response.body);
    }

    async function debt(
      debtName: string,
      days: number,
      values: Record<string, unknown> = {},
    ): Promise<string> {
      const response = await m.agent
        .post(`${m.base}/debts`)
        .send({
          kind: 'installment',
          name: debtName,
          icon: 'vehicle',
          aprBps: 1200,
          owed: '17800000',
          principal: '30000000',
          lender: 'FE',
          minPayment: '1650000',
          dueDay: Number(addDays(TODAY, days).slice(8)),
          ...values,
        })
        .expect(201);
      return debtsViewSchema
        .parse(response.body)
        .debts.find((each) => each.name === debtName)!.id;
    }

    return { ...m, categoryId, entry, startedOn, insights, debt };
  }

  it('gives a month by month series and the categories of the month (AC-2)', async () => {
    const m = await member('An');
    const wallet = await m.agent
      .post(`${m.base}/wallets`)
      .send({ type: 'bank', name: 'Ngân hàng', openingBalance: '10000000' })
      .expect(201);
    const bank = (wallet.body.id ?? wallet.body.wallet.id) as string;

    // Day 15 of a past month is inside it in every month.
    const dayIn = (monthsAgo: number, day = '15') =>
      `${addMonths(MONTH, -monthsAgo)}-${day}`;
    await m.startedOn(dayIn(3, '01'));
    // Before the workspace's first month: part of every point.
    await m.entry('expense', '500000', 'Ăn uống', dayIn(5));
    await m.entry('income', '3000000', 'Lương', dayIn(2), bank);
    await m.entry('expense', '1000000', 'Ăn uống', dayIn(1, '01'));
    await m.entry('income', '2000000', 'Lương', TODAY, bank);
    await m.entry('expense', '300000', 'Ăn uống');
    await m.entry('expense', '45000', 'Cà phê');
    // A transfer changes no total and is no spending.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '700000',
        walletId: bank,
        toWalletId: m.walletId,
        occurredAt: noon(TODAY),
      })
      .expect(201);

    const found = await m.insights();

    expect(found.month).toBe(MONTH);
    expect(found.assets).toEqual([
      { month: addMonths(MONTH, -3), total: 9_500_000n },
      { month: addMonths(MONTH, -2), total: 12_500_000n },
      { month: addMonths(MONTH, -1), total: 11_500_000n },
      { month: MONTH, total: 13_155_000n },
    ]);
    const overview = overviewSchema.parse(
      (await m.agent.get(`${m.base}/overview`).expect(200)).body,
    );
    expect(found.assets.at(-1)!.total).toBe(overview.totalAssets);
    expect(found.income).toMatchObject({
      total: overview.monthIncome,
      categories: [{ name: 'Lương', amount: 2_000_000n }],
    });
    expect(found.spending.total).toBe(overview.monthExpense);
    expect(
      found.spending.categories.reduce((sum, each) => sum + each.amount, 0n),
    ).toBe(found.spending.total);
    // "Cà phê" counts under its parent, whatever that is in the default set.
    const listed = await m.agent.get(`${m.base}/categories`).expect(200);
    const all = listed.body.categories as {
      id: string;
      parentId: string | null;
    }[];
    for (const each of found.spending.categories) {
      expect(all.find((item) => item.id === each.categoryId)!.parentId).toBe(
        null,
      );
    }
    // The 1st of last month is within the same days, whatever today is.
    expect(found.spending.previousTotal).toBe(1_000_000n);
  });

  it('lists only what comes up within 14 days (AC-3)', async () => {
    const m = await member('Bình');
    const soon = await m.debt('Sắp đến', 5);
    await m.debt('Xa quá', 15);
    const paid = await m.debt('Trả rồi', 2);
    await m.agent
      .post(`${m.base}/debts/${paid}/payments`)
      .send({ amount: '1650000', walletId: m.walletId, categoryId: m.foodId })
      .expect(201);
    await m.debt('Hết nợ', 1, { owed: '0' });

    const inWindow = await m.createRule({
      amount: '260000',
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=' + Number(addDays(TODAY, 3).slice(8)),
      startsOn: addDays(TODAY, 3),
      title: 'Netflix',
    });
    await m.createRule({ startsOn: addDays(TODAY, 14), title: 'Ngoài hạn' });
    await m.createRule({
      kind: 'income',
      categoryId: m.salaryId,
      startsOn: addDays(TODAY, 1),
    });
    const paused = await m.createRule({
      startsOn: addDays(TODAY, 1),
      title: 'Tạm dừng',
    });
    await m.agent.post(`${m.rules}/${paused.id}/pause`).expect(200);

    const { upcoming } = await m.insights();

    expect(upcoming.payments).toEqual([
      {
        type: 'recurring',
        id: inWindow.id,
        name: 'Netflix',
        dueOn: addDays(TODAY, 3),
        amount: 260_000n,
      },
      {
        type: 'debt',
        id: soon,
        name: 'Sắp đến',
        dueOn: addDays(TODAY, 5),
        amount: 1_650_000n,
      },
    ]);
    expect(upcoming.total).toBe(1_910_000n);
  });

  it('suggests one thing for each rule met, in order (AC-4)', async () => {
    const m = await member('Chi');
    expect((await m.insights()).suggestions).toEqual([]);

    const previous = budgetPeriod(addDays(budgetPeriod(TODAY, 1).start, -1), 1);
    await m.startedOn(previous.start);
    await m.entry('expense', '900000', 'Cà phê', previous.start);
    const planned = budgetViewSchema.parse(
      (
        await m.agent
          .post(`${m.base}/budget`)
          .send({ method: 'jars', income: '2000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    // 55% of 2.000.000 is 1.100.000, of which this is over 85%.
    await m.entry('expense', '1240000', 'Cà phê');
    const debtId = await m.debt('Xe', 2);
    await m.agent
      .post(`${m.base}/goals`)
      .send({
        kind: 'sinking',
        name: 'Tết',
        icon: 'gift',
        target: '15000000',
        deadline: addMonths(MONTH, 1),
        newWallet: { name: 'Để dành', type: 'bank', openingBalance: '0' },
      })
      .expect(201);

    const { suggestions } = await m.insights();

    expect(suggestions.map((each) => each.type)).toEqual([
      'debt_due',
      'bucket_high',
      'goal_behind',
      'category_up',
    ]);
    expect(suggestions[0]).toMatchObject({
      key: `debt_due:${debtId}:${addDays(TODAY, 2)}`,
      amount: 1_650_000n,
    });
    expect(suggestions[1]!.key).toContain(planned.period.start);
    expect(suggestions[3]).toMatchObject({
      categoryName: 'Cà phê',
      spent: 1_240_000n,
      average: 900_000n,
      percent: 37,
    });
    expect((await m.insights()).suggestions.map((each) => each.key)).toEqual(
      suggestions.map((each) => each.key),
    );
  });

  it('answers sums past the cap of one entry (AC-5)', async () => {
    const m = await member('Dung');
    await m.entry('income', MAX, 'Lương');
    await m.entry('income', MAX, 'Lương');
    const huge = BigInt(MAX) * 2n;

    const overview = overviewSchema.parse(
      (await m.agent.get(`${m.base}/overview`).expect(200)).body,
    );
    expect(overview.monthIncome).toBe(huge);
    expect(overview.totalAssets).toBe(huge);
    const found = await m.insights();
    expect(found.income.total).toBe(huge);
    expect(found.assets.at(-1)!.total).toBe(huge);
  });

  it('lets a member read, and nobody else (AC-6)', async () => {
    const owner = await member('Giang');
    const guest = await member('Hà');
    const stranger = await member('Khoa');
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });
    await owner.entry('expense', '70000', 'Ăn uống');

    const seen = await guest.agent
      .get(`${owner.base}/overview/insights`)
      .expect(200);
    expect(overviewInsightsSchema.parse(seen.body).spending.total).toBe(
      70_000n,
    );
    const refused = await stranger.agent
      .get(`${owner.base}/overview/insights`)
      .expect(403);
    expect(apiErrorSchema.parse(refused.body).code).toBe('FORBIDDEN');
    // A workspace sees its own figures only.
    expect((await stranger.insights()).spending.total).toBe(0n);
  });

  it('gives what came in and was spent in each month (cash flow)', async () => {
    const m = await member('Hải');
    const dayIn = (monthsAgo: number, day = '15') =>
      `${addMonths(MONTH, -monthsAgo)}-${day}`;
    await m.startedOn(dayIn(3, '01'));
    const added = await m.agent
      .post(`${m.base}/wallets`)
      .send({
        type: 'bank',
        name: 'Giữ hộ',
        openingBalance: '10000000',
        includeInNetWorth: false,
      })
      .expect(201);
    const held = added.body.id as string;
    // Before the first month of the series, so in no entry.
    await m.entry('income', '900000', 'Lương', dayIn(5));
    await m.entry('income', '3000000', 'Lương', dayIn(3));
    await m.entry('expense', '120000', 'Ăn uống', dayIn(3));
    await m.entry('expense', '50000', 'Cà phê', dayIn(2), held);
    // Half past midnight of day 1, which is still last month in UTC.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '7000',
        walletId: m.walletId,
        categoryId: m.categoryId('Ăn uống'),
        occurredAt: `${dayIn(1, '01')}T00:30:00+07:00`,
      })
      .expect(201);
    await m.entry('income', '2000000', 'Lương');
    await m.entry('expense', '300000', 'Ăn uống');
    const gone = await m.entry('expense', '999000', 'Ăn uống');
    await m.agent
      .delete(`${m.base}/transactions/${gone.body.id as string}`)
      .expect(204);
    // A date after today waits for its own day.
    const tomorrow = addDays(TODAY, 1);
    if (monthOf(tomorrow) === MONTH) {
      await m.entry('expense', '888000', 'Ăn uống', tomorrow);
    }
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '700000',
        walletId: held,
        toWalletId: m.walletId,
        occurredAt: noon(TODAY),
      })
      .expect(201);
    // One adjustment up and one down, each of them in this month.
    for (const balance of ['20000000', '15000000']) {
      await m.agent
        .patch(`${m.base}/wallets/${m.walletId}`)
        .send({ balance })
        .expect(200);
    }

    const found = await m.insights();

    expect(found.cashFlow).toEqual([
      { month: addMonths(MONTH, -3), income: 3_000_000n, expense: 120_000n },
      { month: addMonths(MONTH, -2), income: 0n, expense: 50_000n },
      { month: addMonths(MONTH, -1), income: 0n, expense: 7_000n },
      { month: MONTH, income: 2_000_000n, expense: 300_000n },
    ]);
    expect(found.assets.map((point) => point.month)).toEqual(
      found.cashFlow.map((point) => point.month),
    );
    const fresh = await member('Mới');
    expect((await fresh.insights()).cashFlow).toEqual([
      { month: MONTH, income: 0n, expense: 0n },
    ]);
  });

  it('sets each category beside the same days of last month', async () => {
    const m = await member('Khánh');
    const last = addMonths(MONTH, -1);
    const first = `${last}-01`;
    await m.startedOn(`${addMonths(MONTH, -2)}-01`);
    await m.entry('expense', '1250000', 'Hóa đơn');
    await m.entry('expense', '85000', 'Ăn uống');
    await m.entry('expense', '40000', 'Cà phê');
    await m.entry('expense', '60000', 'Mua sắm');
    await m.entry('expense', '1000000', 'Hóa đơn', first);
    await m.entry('expense', '30000', 'Ăn uống', first);
    await m.entry('expense', '20000', 'Cà phê', first);
    // Spent last month after the same days, where such a day exists.
    const after = addDays(previousSpan(TODAY).end, 1);
    const later = monthOf(after) === last;
    if (later) await m.entry('expense', '500000', 'Mua sắm', after);

    const { spending } = await m.insights();

    expect(
      spending.categories.map(({ name, amount, previous }) => ({
        name,
        amount,
        previous,
      })),
    ).toEqual([
      { name: 'Hóa đơn', amount: 1_250_000n, previous: 1_000_000n },
      { name: 'Ăn uống', amount: 125_000n, previous: 50_000n },
      { name: 'Mua sắm', amount: 60_000n, previous: 0n },
    ]);
    expect(spending.previousTotal).toBe(1_050_000n);
  });

  it('says what the total and each wallet moved (changes)', async () => {
    const m = await member('Lan');
    const last = addMonths(MONTH, -1);
    await m.startedOn(`${addMonths(MONTH, -3)}-01`);
    const wallet = async (name: string, openingBalance: string, more = {}) =>
      (
        await m.agent
          .post(`${m.base}/wallets`)
          .send({ type: 'bank', name, openingBalance, ...more })
          .expect(201)
      ).body.id as string;
    const bank = await wallet('Ngân hàng', '10000000');
    const held = await wallet('Giữ hộ', '5000000', {
      includeInNetWorth: false,
    });
    const old = await wallet('Ví cũ', '0');
    const fresh = await wallet('Ví mới', '900000');
    const older = `${addMonths(MONTH, -2)}-15`;
    /** The same day of last month, which the total is compared with. */
    const then = previousSpan(TODAY).end;

    await m.entry('income', '3000000', 'Lương', older, bank);
    await m.entry('income', '100000', 'Lương', older, old);
    await m.entry('expense', '200000', 'Ăn uống', `${last}-01`, bank);
    // The last half hour of that day is still in it.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '7000',
        walletId: bank,
        categoryId: m.categoryId('Ăn uống'),
        occurredAt: `${then}T23:30:00+07:00`,
      })
      .expect(201);
    // Later last month, where such a day exists: in the total's change alone.
    const after = addDays(then, 1);
    const later = monthOf(after) === last;
    if (later) await m.entry('expense', '400000', 'Ăn uống', after, bank);
    await m.entry('income', '2000000', 'Lương', TODAY, bank);
    await m.entry('expense', '300000', 'Ăn uống');
    await m.entry('expense', '100000', 'Ăn uống', TODAY, old);
    await m.entry('expense', '50000', 'Ăn uống', TODAY, fresh);
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '700000',
        walletId: bank,
        toWalletId: held,
        occurredAt: noon(TODAY),
      })
      .expect(201);
    // An adjustment up of 1.300.000, then the archive of the emptied wallet.
    await m.agent
      .patch(`${m.base}/wallets/${m.walletId}`)
      .send({ balance: '1000000' })
      .expect(200);
    await m.agent
      .post(`${m.base}/wallets/${old}/archive`)
      .send({ rules: 0, goals: 0 })
      .expect(200);

    const found = await m.insights();

    const overview = overviewSchema.parse(
      (await m.agent.get(`${m.base}/overview`).expect(200)).body,
    );
    // 10.000.000 + 3.000.000 - 200.000 - 7.000, with 100.000 in the old
    // wallet and the 900.000 that the new one opened with.
    expect(found.changes.total).toEqual({
      day: then,
      previous: 13_793_000n,
      amount: overview.totalAssets - 13_793_000n,
    });
    expect(found.changes.total!.amount).toBe(later ? 1_750_000n : 2_150_000n);
    expect(
      new Map(
        found.changes.wallets.map((each) => [each.walletId, each.amount]),
      ),
    ).toEqual(
      new Map([
        [m.walletId, 1_000_000n],
        [bank, 1_300_000n],
        [held, 700_000n],
        [old, -100_000n],
        [fresh, -50_000n],
      ]),
    );

    const begun = await member('Minh');
    await begun.entry('expense', '45000', 'Ăn uống');
    const { changes } = await begun.insights();
    expect(changes.total).toBeNull();
    expect(changes.wallets).toEqual([
      { walletId: begun.walletId, amount: -45_000n },
    ]);
  });

  it('computes what was owed at each month end (trends)', async () => {
    const m = await member('Nga');
    const dayIn = (monthsAgo: number, day: string) =>
      `${addMonths(MONTH, -monthsAgo)}-${day}`;
    await m.startedOn(dayIn(3, '01'));
    const madeOn = (debtId: string, day: string) =>
      db
        .update(debts)
        .set({ createdAt: new Date(noon(day)) })
        .where(eq(debts.id, debtId));
    /** Moves the entry of that amount, which the API dated today. */
    const datedOn = (amount: bigint, day: string) =>
      db
        .update(transactions)
        .set({ occurredAt: new Date(noon(day)) })
        .where(
          and(
            eq(transactions.workspaceId, m.workspaceId),
            eq(transactions.amount, amount),
          ),
        );
    /** A payment of a loan, which has a category, or of a card. */
    const pay = (debtId: string, amount: string, category?: string) =>
      m.agent
        .post(`${m.base}/debts/${debtId}/payments`)
        .send({
          amount,
          walletId: m.walletId,
          ...(category ? { categoryId: m.categoryId(category) } : {}),
        })
        .expect(201);

    const loan = await m.debt('Vay xe', 5, { owed: '10000000' });
    await madeOn(loan, dayIn(3, '02'));
    const card = debtsViewSchema
      .parse(
        (
          await m.agent
            .post(`${m.base}/debts`)
            .send({
              kind: 'credit_card',
              name: 'Thẻ VIB',
              icon: 'card',
              aprBps: 2800,
              owed: '2000000',
              minPayment: '100000',
              statementDay: 20,
              dueDay: 5,
              newWallet: { name: 'VIB Visa', creditLimit: '20000000' },
            })
            .expect(201)
        ).body,
      )
      .debts.find((each) => each.name === 'Thẻ VIB')!;
    await madeOn(card.id, dayIn(3, '02'));
    await pay(loan, '1000000', 'Hóa đơn');
    await datedOn(1_000_000n, dayIn(2, '10'));
    await pay(loan, '500000', 'Hóa đơn');
    await m.entry(
      'expense',
      '300000',
      'Ăn uống',
      dayIn(2, '12'),
      card.walletId!,
    );
    await pay(card.id, '800000');
    await datedOn(800_000n, dayIn(1, '05'));
    const late = await m.debt('Vay bạn', 6, { owed: '4000000' });
    await madeOn(late, dayIn(1, '20'));

    const owedAt = async () =>
      (await m.insights()).trends.debt.map(({ month, owed }) => [month, owed]);
    const months = [3, 2, 1, 0].map((ago) => addMonths(MONTH, -ago));
    const expected = (owed: bigint[]) =>
      months.map((month, index) => [month, owed[index]!]);

    expect(await owedAt()).toEqual(
      expected([12_000_000n, 11_300_000n, 14_500_000n, 14_000_000n]),
    );
    // An edit of what is owed moves the past of the line with it.
    await m.agent
      .patch(`${m.base}/debts/${loan}`)
      .send({ owed: '7500000' })
      .expect(200);
    expect(await owedAt()).toEqual(
      expected([11_000_000n, 10_300_000n, 13_500_000n, 13_000_000n]),
    );
  });

  it('gives what each budget period had left, and last month of income', async () => {
    const m = await member('Oanh');
    const last = addMonths(MONTH, -1);
    await m.startedOn(`${addMonths(MONTH, -4)}-01`);
    // Opened the current period at least five days ago, so that the one before
    // it is past its day of grace.
    const startDay = Math.min(Number(addDays(TODAY, -5).slice(8)), 28);
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'jars', income: '10000000', startDay })
      .expect(201);
    const open = budgetPeriod(TODAY, startDay);
    const second = budgetPeriod(addDays(open.start, -1), startDay);
    const first = budgetPeriod(addDays(second.start, -1), startDay);
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: first.start })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    await m.entry('expense', '1000000', 'Ăn uống', first.start);
    await m.agent
      .post(`${m.base}/budget/close`)
      .send({ periodStart: first.start })
      .expect(200);
    // After the close, so the snapshot does not hold it.
    await m.entry('expense', '500000', 'Ăn uống', first.start);
    await m.entry('expense', '4000000', 'Ăn uống', second.start);
    await m.entry('expense', '12000000', 'Hóa đơn', TODAY);
    await m.entry('income', '1200000', 'Lương', `${last}-01`);
    await m.entry('income', '2000000', 'Lương', TODAY);
    const after = addDays(previousSpan(TODAY).end, 1);
    if (monthOf(after) === last) {
      await m.entry('income', '9000000', 'Lương', after);
    }

    const { trends, income } = await m.insights();

    const viewOf = async (periodStart: string) =>
      budgetViewSchema.parse(
        (
          await m.agent
            .get(`${m.base}/budget`)
            .query({ periodStart })
            .expect(200)
        ).body,
      );
    expect(trends.budget.map((point) => point.start)).toEqual([
      first.start,
      second.start,
      open.start,
    ]);
    expect(trends.budget[0]!.left).toBe(9_000_000n);
    for (const point of trends.budget) {
      const view = await viewOf(point.start);
      const left = view.plan!.income - view.spentTotal;
      expect(point.left).toBe(left > 0n ? left : 0n);
    }
    // More was spent than came in, which leaves nothing.
    expect(trends.budget.at(-1)!.left).toBe(0n);
    expect(income.previousTotal).toBe(1_200_000n);
    expect((await (await member('Phú')).insights()).trends).toEqual({
      debt: [{ month: MONTH, owed: 0n }],
      budget: [],
    });
  });
});
