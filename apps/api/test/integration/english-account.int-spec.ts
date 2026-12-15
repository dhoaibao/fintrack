import {
  budgetViewSchema,
  overviewInsightsSchema,
  debtsViewSchema,
  goalsViewSchema,
  installmentDates,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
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
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { categories as categoryRows } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { localToday } from './support/recurring.js';

interface Named {
  id: string;
  name: string;
  parentId?: string | null;
}

describe('an English account (ADR-090)', () => {
  let app: INestApplication;
  let db: Db;
  let job: BudgetWriteService;
  const uniqueIp = createIpAllocator('198.18.9', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    job = app.get(BudgetWriteService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(language?: 'vi' | 'en') {
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name: 'Lan',
      ip: uniqueIp(),
      language,
    });
    const sent = vi
      .mocked(BrevoEmailSender.prototype.send)
      .mock.calls.map(([message]) => message);
    const list = await agent.get('/api/workspaces').expect(200);
    const workspace = list.body.workspaces[0] as Named;
    const base = `/api/workspaces/${workspace.id}`;
    const wallets = async (of = base) =>
      (await agent.get(`${of}/wallets`).expect(200)).body.wallets as Named[];
    const categories = async (of = base) =>
      (await agent.get(`${of}/categories`).expect(200)).body
        .categories as Named[];
    const categoryId = async (name: string) =>
      (await categories()).find((each) => each.name === name)!.id;
    const stored = () =>
      db
        .select()
        .from(transactions)
        .where(eq(transactions.workspaceId, workspace.id));
    const entry = async (
      kind: 'income' | 'expense',
      category: string,
      amount: string,
    ) =>
      agent
        .post(`${base}/transactions`)
        .send({
          kind,
          amount,
          walletId: (await wallets())[0]!.id,
          categoryId: await categoryId(category),
          occurredAt: new Date().toISOString(),
        })
        .expect(201);
    return {
      agent,
      user,
      sent,
      workspace,
      base,
      wallets,
      categories,
      categoryId,
      stored,
      entry,
    };
  }

  const ENGLISH_CATEGORIES = [
    'Bills',
    'Bonus',
    'Coffee',
    'Education',
    'Entertainment',
    'Food and drink',
    'Health',
    'Other',
    'Other income',
    'Salary',
    'Shopping',
    'Transport',
  ];

  it('signs up with English emails and English default names', async () => {
    const m = await member('en');

    expect(m.sent.at(-1)!.subject).toBe(
      'Verify the email of your FinTrack account',
    );
    expect(m.sent.at(-1)!.html).toContain('lang="en"');
    expect(m.workspace.name).toBe('Personal');
    expect((await m.wallets()).map((each) => each.name)).toEqual(['Cash']);
    const categories = await m.categories();
    expect(categories.map((each) => each.name).sort()).toEqual(
      ENGLISH_CATEGORIES,
    );
    const food = categories.find((each) => each.name === 'Food and drink')!;
    expect(categories.find((each) => each.name === 'Coffee')!.parentId).toBe(
      food.id,
    );

    const send = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    send.mockClear();
    await request(app.getHttpServer())
      .post('/api/auth/request-password-reset')
      .set('x-forwarded-for', uniqueIp())
      .send({ email: m.user.email, redirectTo: '/reset-password' })
      .expect(200);
    // The send is not awaited by the route.
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls.at(-1)![0].html).toContain('lang="en"');
  });

  it('keeps Vietnamese emails and names without a language', async () => {
    const m = await member();

    expect(m.sent.at(-1)!.subject).toBe('Xác thực email tài khoản FinTrack');
    expect(m.workspace.name).toBe('Cá nhân');
    expect((await m.wallets()).map((each) => each.name)).toEqual(['Tiền mặt']);
  });

  it('writes English names in a new workspace, a plan, a fund, and a purchase', async () => {
    const m = await member('en');

    const second = await m.agent
      .post('/api/workspaces')
      .send({ name: 'Family' })
      .expect(201);
    const other = `/api/workspaces/${second.body.id as string}`;
    expect((await m.wallets(other)).map((each) => each.name)).toEqual(['Cash']);
    expect((await m.categories(other)).map((each) => each.name).sort()).toEqual(
      ENGLISH_CATEGORIES,
    );

    // The salary suggestion and the default mapping read the English names.
    await m.entry('income', 'Salary', '12000000');
    const before = budgetViewSchema.parse(
      (await m.agent.get(`${m.base}/budget`).expect(200)).body,
    );
    expect(before.salarySuggestion).not.toBeNull();

    const view = budgetViewSchema.parse(
      (
        await m.agent
          .post(`${m.base}/budget`)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    expect(view.buckets.map((each) => each.name)).toEqual([
      'Essentials',
      'Savings',
      'Education',
      'Enjoyment',
      'Financial freedom',
      'Giving',
    ]);
    const essentials = view.buckets[0]!.id;
    const mapped = view.mapping
      .filter((each) => each.bucketId === essentials)
      .map((each) => each.categoryId)
      .sort();
    const expected = await Promise.all(
      ['Food and drink', 'Coffee', 'Transport', 'Bills', 'Health', 'Other'].map(
        (name) => m.categoryId(name),
      ),
    );
    expect(mapped).toEqual(expected.sort());

    await m.agent
      .patch(`${m.base}/budget/automation`)
      .send({ splitOnPayday: true })
      .expect(200);
    expect(await job.splitPayday(m.workspace.id)).toBe(true);

    const switched = budgetViewSchema.parse(
      (
        await m.agent
          .patch(`${m.base}/budget`)
          .send({ method: 'fifty_thirty_twenty' })
          .expect(200)
      ).body,
    );
    expect(switched.plan!.income).toBe(12_000_000n);
    expect(switched.buckets.map((each) => each.name)).toEqual([
      'Needs',
      'Wants',
      'Savings and debt repayment',
    ]);

    const free = await m.agent
      .post(`${m.base}/wallets`)
      .send({ type: 'bank', name: 'Rainy day', openingBalance: '0' })
      .expect(201);
    const goals = goalsViewSchema.parse(
      (
        await m.agent
          .post(`${m.base}/goals`)
          .send({
            kind: 'emergency',
            months: 6,
            walletId: free.body.id as string,
          })
          .expect(201)
      ).body,
    );
    expect(
      JSON.stringify(goals, (_, value: unknown) =>
        typeof value === 'bigint' ? String(value) : value,
      ),
    ).toContain('Emergency fund');

    const debts = debtsViewSchema.parse(
      (
        await m.agent
          .post(`${m.base}/debts`)
          .send({
            kind: 'pay_later',
            name: 'SPayLater',
            icon: 'card',
            aprBps: 0,
            owed: '0',
            newWallet: { name: 'SPayLater' },
            statementDay: 24,
          })
          .expect(201)
      ).body,
    );
    await m.agent
      .post(`${m.base}/debts/${debts.debts[0]!.id}/purchases`)
      .send({
        title: 'Headphones',
        categoryId: await m.categoryId('Shopping'),
        price: '300000',
        completedOn: localToday(),
        installments: installmentDates(localToday(), 24, 3).map((dueOn) => ({
          dueOn,
          amount: '108850',
        })),
      })
      .expect(201);
    expect((await m.stored()).map((each) => each.title)).toContain(
      'Installment fee · Headphones',
    );
  });

  const setLanguage = (userId: string, language: 'vi' | 'en') =>
    db.update(users).set({ language }).where(eq(users.id, userId));

  it('titles a new adjustment in English and renames nothing', async () => {
    const m = await member();
    await setLanguage(m.user.id, 'en');
    const [cash] = await m.wallets();

    await m.agent
      .patch(`${m.base}/wallets/${cash!.id}`)
      .send({ balance: '500000' })
      .expect(200);

    expect((await m.stored()).map((each) => each.title)).toEqual([
      'Balance adjustment',
    ]);
    expect((await m.wallets()).map((each) => each.name)).toEqual(['Tiền mặt']);
    // The default categories are named for the reader (ADR-097); the rows keep
    // the name they were written with.
    expect((await m.categories()).map((each) => each.name).sort()).toEqual(
      ENGLISH_CATEGORIES,
    );
    const kept = await db
      .select({ name: categoryRows.name })
      .from(categoryRows)
      .where(eq(categoryRows.workspaceId, m.workspace.id));
    expect(kept.map((each) => each.name)).toContain('Lương');
    expect(kept.map((each) => each.name)).not.toContain('Salary');
  });

  it('names the default categories for whoever reads them (ADR-097)', async () => {
    const m = await member();
    const own = await m.agent
      .post(`${m.base}/categories`)
      .send({
        name: 'Freelance',
        kind: 'income',
        icon: 'briefcase',
        colorToken: 'green',
      })
      .expect(201);
    // Kept in the order that the API gives, which the last check compares.
    const asVietnamese = (await m.categories()).map((each) => each.name);
    expect(asVietnamese).toContain('Lương');
    expect(asVietnamese).toContain('Freelance');

    await setLanguage(m.user.id, 'en');
    const asEnglish = await m.categories();
    expect(asEnglish.map((each) => each.name).sort()).toEqual(
      [...ENGLISH_CATEGORIES, 'Freelance'].sort(),
    );
    const food = asEnglish.find((each) => each.name === 'Food and drink')!;
    expect(asEnglish.find((each) => each.name === 'Coffee')!.parentId).toBe(
      food.id,
    );
    expect(asEnglish.find((each) => each.id === own.body.id)!.name).toBe(
      'Freelance',
    );

    // Back in Vietnamese the names and their order are those of before, with
    // no sorting of ours in between (AC-2).
    await setLanguage(m.user.id, 'vi');
    expect((await m.categories()).map((each) => each.name)).toEqual(
      asVietnamese,
    );
  });

  it('shows the insights and the budget in the language of the reader (ADR-097)', async () => {
    const m = await member();
    await m.entry('expense', 'Ăn uống', '100000');
    await m.entry('income', 'Lương', '12000000');
    // Zero-based keeps no default mapping, so the spending is an unmapped line.
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'zero_based', income: '10000000', startDay: 1 })
      .expect(201);

    await setLanguage(m.user.id, 'en');

    const insights = overviewInsightsSchema.parse(
      (await m.agent.get(`${m.base}/overview/insights`).expect(200)).body,
    );
    expect(insights.spending.categories.map((each) => each.name)).toEqual([
      'Food and drink',
    ]);
    expect(insights.income.categories.map((each) => each.name)).toEqual([
      'Salary',
    ]);
    const view = budgetViewSchema.parse(
      (await m.agent.get(`${m.base}/budget`).expect(200)).body,
    );
    expect(view.unmapped.map((each) => each.name)).toEqual(['Food and drink']);

    // The answer of a write names them for whoever wrote, as a read does.
    const written = budgetViewSchema.parse(
      (
        await m.agent
          .patch(`${m.base}/budget`)
          .send({ income: '11000000' })
          .expect(200)
      ).body,
    );
    expect(written.unmapped.map((each) => each.name)).toEqual([
      'Food and drink',
    ]);
  });
});
