import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  categorySchema,
  overviewSchema,
  transactionListSchema,
  transactionSchema,
  walletSchema,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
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
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { OverviewService } from '../../src/insight/overview.service.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

describe('Bookkeeping API integration', () => {
  let app: INestApplication;
  let db: Db;
  let overviewService: OverviewService;
  const uniqueIp = createIpAllocator('203.0.113', 10);

  async function setupMember(name: string) {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
    });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;

    const walletsRes = await agent
      .get(`/api/workspaces/${workspaceId}/wallets`)
      .expect(200);
    const cashWalletId = walletsRes.body.wallets[0].id as string;

    const catsRes = await agent
      .get(`/api/workspaces/${workspaceId}/categories`)
      .expect(200);
    const parsedCats = (catsRes.body.categories as unknown[]).map((c) =>
      categorySchema.parse(c),
    );

    const expenseCategoryId = parsedCats.find((c) => c.name === 'Cà phê')!.id;
    const altExpenseCategoryId = parsedCats.find(
      (c) => c.name === 'Di chuyển',
    )!.id;
    const incomeCategoryId = parsedCats.find((c) => c.kind === 'income')!.id;

    return {
      agent,
      workspaceId,
      cashWalletId,
      expenseCategoryId,
      altExpenseCategoryId,
      incomeCategoryId,
      categories: parsedCats,
    };
  }

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    overviewService = app.get(OverviewService);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists and creates wallets with computed balances (including negative) and lists ordered categories', async () => {
    const m = await setupMember('Bình');
    expect(m.categories).toHaveLength(12);

    const createBank = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/wallets`)
      .send({
        type: 'bank',
        name: 'Vietcombank',
        openingBalance: '1000000',
      })
      .expect(201);
    const bank = walletSchema.parse(createBank.body);
    expect(bank.balance).toBe(1_000_000n);

    // Expense exceeding cash opening balance (0) produces negative wallet balance.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '35000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-11-26T08:15:00+07:00',
      })
      .expect(201);

    // Transfer 200.000 from bank to cash.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'transfer',
        amount: '200000',
        walletId: bank.id,
        toWalletId: m.cashWalletId,
        occurredAt: '2026-11-26T09:00:00+07:00',
      })
      .expect(201);

    // Income 500.000 into bank.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'income',
        amount: '500000',
        walletId: bank.id,
        categoryId: m.incomeCategoryId,
        occurredAt: '2026-11-26T10:00:00+07:00',
      })
      .expect(201);

    const walletsAfter = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/wallets`)
      .expect(200);
    const parsedWallets = (walletsAfter.body.wallets as unknown[]).map((w) =>
      walletSchema.parse(w),
    );
    const cashAfter = parsedWallets.find((w) => w.id === m.cashWalletId)!;
    const bankAfter = parsedWallets.find((w) => w.id === bank.id)!;

    expect(cashAfter.balance).toBe(165_000n); // 0 - 35000 + 200000
    expect(bankAfter.balance).toBe(1_300_000n); // 1000000 - 200000 + 500000

    // Extra expense of 200.000 on cash drops its balance negative (-35000).
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '200000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-11-26T11:00:00+07:00',
      })
      .expect(201);

    const walletsNeg = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/wallets`)
      .expect(200);
    expect(walletsNeg.body.wallets[0].balance).toBe('-35000');
  });

  it('lists a wallet whose balance is past the cap of one entry', async () => {
    const m = await setupMember('Cẩm');
    const cap = '999999999999999';
    const created = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/wallets`)
      .send({ type: 'bank', name: 'Quỹ lớn', openingBalance: cap })
      .expect(201);
    const bank = walletSchema.parse(created.body);

    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'income',
        amount: '1',
        walletId: bank.id,
        categoryId: m.incomeCategoryId,
        occurredAt: '2026-11-26T10:00:00+07:00',
      })
      .expect(201);

    const listed = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/wallets`)
      .expect(200);
    const found = (
      listed.body.wallets as { id: string; balance: string }[]
    ).find((wallet) => wallet.id === bank.id);
    expect(found?.balance).toBe('1000000000000000');
  });

  it('creates split expenses, replaces via PUT, soft-deletes, and restores via idempotent undo', async () => {
    const m = await setupMember('Chi');

    const createdRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '105000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-11-26T19:05:00+07:00',
        title: '  Lẩu Manwah  ',
        note: 'Lẩu với team',
        split: {
          totalAmount: '420000',
          peopleCount: 4,
        },
      })
      .expect(201);

    expect(createdRes.body.title).toBe('Lẩu Manwah');
    expect(createdRes.body.split).toEqual({
      totalAmount: '420000',
      peopleCount: 4,
      myShare: '105000',
    });
    const created = transactionSchema.parse(createdRes.body);
    expect(created.title).toBe('Lẩu Manwah');
    expect(created.split?.myShare).toBe(105_000n);

    // Replace whole transaction (drops split, updates amount, category, & title).
    const replacedRes = await m.agent
      .put(`/api/workspaces/${m.workspaceId}/transactions/${created.id}`)
      .send({
        kind: 'expense',
        amount: '52000',
        walletId: m.cashWalletId,
        categoryId: m.altExpenseCategoryId,
        occurredAt: '2026-11-26T20:00:00+07:00',
        title: 'Grab',
        note: 'Grab về nhà',
      })
      .expect(200);
    expect(replacedRes.body.amount).toBe('52000');
    expect(replacedRes.body.title).toBe('Grab');
    expect(replacedRes.body.split).toBeNull();
    expect(replacedRes.body.categoryId).toBe(m.altExpenseCategoryId);

    // Soft-delete -> 204; later GET/PUT/DELETE answer 404, and balance/list/overview exclude it.
    await m.agent
      .delete(`/api/workspaces/${m.workspaceId}/transactions/${created.id}`)
      .expect(204);

    for (const req of [
      m.agent.get(
        `/api/workspaces/${m.workspaceId}/transactions/${created.id}`,
      ),
      m.agent
        .put(`/api/workspaces/${m.workspaceId}/transactions/${created.id}`)
        .send({
          kind: 'expense',
          amount: '1000',
          walletId: m.cashWalletId,
          categoryId: m.expenseCategoryId,
          occurredAt: '2026-11-26T20:00:00+07:00',
        }),
      m.agent.delete(
        `/api/workspaces/${m.workspaceId}/transactions/${created.id}`,
      ),
    ]) {
      const res = await req;
      expect(res.status).toBe(404);
      expect(apiErrorSchema.strict().parse(res.body).code).toBe('NOT_FOUND');
    }

    const listWhileDeleted = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions`)
      .expect(200);
    expect(listWhileDeleted.body.days).toEqual([]);

    const walletsWhileDeleted = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/wallets`)
      .expect(200);
    expect(walletsWhileDeleted.body.wallets[0].balance).toBe('0');

    // Undo restores the row; calling undo again is idempotent 200.
    const undoneRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions/${created.id}/undo`)
      .expect(200);
    expect(undoneRes.body).toEqual(replacedRes.body);

    const undoneAgain = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions/${created.id}/undo`)
      .expect(200);
    expect(undoneAgain.body).toEqual(replacedRes.body);

    const fetched = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions/${created.id}`)
      .expect(200);
    expect(fetched.body).toEqual(replacedRes.body);
  });

  it('rejects unknown, foreign-workspace, and wrong-kind wallet/category references with 400 VALIDATION_FAILED', async () => {
    const m = await setupMember('Dũng');
    const foreign = await setupMember('Giang');

    const bankRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/wallets`)
      .send({ type: 'bank', name: 'MB', openingBalance: '0' })
      .expect(201);
    const bankId = bankRes.body.id as string;

    const badCases: Array<[string, Record<string, unknown>, string]> = [
      [
        'unknown walletId',
        {
          kind: 'expense',
          amount: '35000',
          walletId: randomUUID(),
          categoryId: m.expenseCategoryId,
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'walletId',
      ],
      [
        'foreign walletId',
        {
          kind: 'expense',
          amount: '35000',
          walletId: foreign.cashWalletId,
          categoryId: m.expenseCategoryId,
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'walletId',
      ],
      [
        'foreign toWalletId',
        {
          kind: 'transfer',
          amount: '35000',
          walletId: m.cashWalletId,
          toWalletId: foreign.cashWalletId,
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'toWalletId',
      ],
      [
        'unknown categoryId',
        {
          kind: 'expense',
          amount: '35000',
          walletId: m.cashWalletId,
          categoryId: randomUUID(),
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'categoryId',
      ],
      [
        'foreign categoryId',
        {
          kind: 'expense',
          amount: '35000',
          walletId: m.cashWalletId,
          categoryId: foreign.expenseCategoryId,
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'categoryId',
      ],
      [
        'income category on expense',
        {
          kind: 'expense',
          amount: '35000',
          walletId: bankId,
          categoryId: m.incomeCategoryId,
          occurredAt: '2026-11-26T08:00:00+07:00',
        },
        'categoryId',
      ],
    ];

    for (const [, payload, expectedPath] of badCases) {
      const res = await m.agent
        .post(`/api/workspaces/${m.workspaceId}/transactions`)
        .send(payload);
      expect(res.status).toBe(400);
      const err = apiErrorSchema.strict().parse(res.body);
      expect(err.code).toBe('VALIDATION_FAILED');
      expect(err.details?.some((d) => d.path[0] === expectedPath)).toBe(true);
    }

    const listRes = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions`)
      .expect(200);
    expect(listRes.body.days).toEqual([]);
  });

  it('filters transactions and groups by workspace local day excluding transfers from day totals', async () => {
    const m = await setupMember('Hà');
    const momoRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/wallets`)
      .send({ type: 'ewallet', name: 'MoMo', openingBalance: '500000' })
      .expect(201);
    const momoId = momoRes.body.id as string;

    // 2026-10-31T17:00:00Z is 2026-11-01 00:00:00 in Asia/Ho_Chi_Minh.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '35000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-10-31T17:00:00Z',
        note: 'Cà phê đầu tháng',
      })
      .expect(201);

    // 2026-10-31T16:59:59Z is 2026-10-31 23:59:59 in Asia/Ho_Chi_Minh.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '50000',
        walletId: m.cashWalletId,
        categoryId: m.altExpenseCategoryId,
        occurredAt: '2026-10-31T16:59:59Z',
      })
      .expect(201);

    // Transfer and income on 2026-11-01 local time.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'transfer',
        amount: '100000',
        walletId: m.cashWalletId,
        toWalletId: momoId,
        occurredAt: '2026-11-01T10:00:00+07:00',
      })
      .expect(201);

    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'income',
        amount: '2000000',
        walletId: momoId,
        categoryId: m.incomeCategoryId,
        occurredAt: '2026-11-01T12:00:00+07:00',
      })
      .expect(201);

    const allRes = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions`)
      .expect(200);
    const allList = transactionListSchema.parse(allRes.body);
    expect(allList.days.map((d) => d.date)).toEqual([
      '2026-11-01',
      '2026-10-31',
    ]);
    expect(allList.days[0]!.income).toBe(2_000_000n);
    expect(allList.days[0]!.expense).toBe(35_000n); // transfer excluded from totals
    expect(allList.days[0]!.transactions).toHaveLength(3);

    // Filter by local date range from=2026-11-01&to=2026-11-01 and walletId=momoId (catches incoming transfer + income).
    const filtered = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions`)
      .query({ from: '2026-11-01', to: '2026-11-01', walletId: momoId })
      .expect(200);
    expect(filtered.body.days).toHaveLength(1);
    expect(filtered.body.days[0].transactions).toHaveLength(2);

    // Filter by kind and categoryId.
    const coffeeOnly = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/transactions`)
      .query({ kind: 'expense', categoryId: m.expenseCategoryId })
      .expect(200);
    expect(coffeeOnly.body.days).toHaveLength(1);
    expect(coffeeOnly.body.days[0].transactions).toHaveLength(1);
    expect(coffeeOnly.body.days[0].transactions[0].title).toBeNull();
    expect(coffeeOnly.body.days[0].transactions[0].note).toBe(
      'Cà phê đầu tháng',
    );
  });

  it('computes overview totals and todayTransactions in workspace timezone boundaries', async () => {
    const m = await setupMember('Khang');
    const momoRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/wallets`)
      .send({ type: 'ewallet', name: 'MoMo', openingBalance: '500000' })
      .expect(201);
    const momoId = momoRes.body.id as string;

    // Oct 31 23:59:59+07:00 -> previous month, excluded from Nov monthExpense & Nov 15 today.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '99000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-10-31T16:59:59Z',
      })
      .expect(201);

    // Nov 1 00:00:00+07:00 -> included in Nov monthExpense, not Nov 15 today.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '35000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-10-31T17:00:00Z',
      })
      .expect(201);

    // Nov 15 00:30:00+07:00 -> included in Nov monthIncome and Nov 15 today.
    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'income',
        amount: '1000000',
        walletId: momoId,
        categoryId: m.incomeCategoryId,
        occurredAt: '2026-11-14T17:30:00Z',
        title: 'Lương tháng 11',
      })
      .expect(201);

    // Soft-deleted expense on Nov 15 -> excluded from overview.
    const delRes = await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'expense',
        amount: '20000',
        walletId: m.cashWalletId,
        categoryId: m.expenseCategoryId,
        occurredAt: '2026-11-15T01:00:00Z',
      })
      .expect(201);
    await m.agent
      .delete(`/api/workspaces/${m.workspaceId}/transactions/${delRes.body.id}`)
      .expect(204);

    // Fixed now = 2026-11-15T03:00:00Z (10:00 AM local in Asia/Ho_Chi_Minh).
    const overview = await overviewService.getOverview(
      m.workspaceId,
      new Date('2026-11-15T03:00:00Z'),
    );
    expect(overview.totalAssets).toBe(
      500_000n + 1_000_000n - 99_000n - 35_000n,
    );
    expect(overview.monthIncome).toBe(1_000_000n);
    expect(overview.monthExpense).toBe(35_000n);
    expect(overview.todayTransactions).toHaveLength(1);
    expect(overview.todayTransactions[0]!.amount).toBe(1_000_000n);
    expect(overview.todayTransactions[0]!.title).toBe('Lương tháng 11');

    // Also verify HTTP GET /overview returns schema-valid wire strings.
    const httpOverview = await m.agent
      .get(`/api/workspaces/${m.workspaceId}/overview`)
      .expect(200);
    const parsedHttp = overviewSchema.parse(httpOverview.body);
    expect(parsedHttp.totalAssets).toBe(overview.totalAssets);
  });
});
