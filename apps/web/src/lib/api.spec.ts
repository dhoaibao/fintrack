import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepLanguageInEffect } from './language-in-effect.js';
import {
  ApiRequestError,
  confirmPendingItem,
  contributeToGoal,
  createDebt,
  createGoal,
  createRecurringRule,
  createTransaction,
  deleteDebt,
  deleteGoal,
  deleteRecurringRule,
  discardPendingItem,
  fetchDebts,
  fetchGoals,
  fetchNotifications,
  fetchNotificationSettings,
  fetchPendingItems,
  fetchOverview,
  fetchOverviewInsights,
  fetchRecurringRules,
  fetchTransactions,
  fetchWorkspaces,
  markNotificationsRead,
  parseQuickAdd,
  pauseRecurringRule,
  payDebt,
  resumeRecurringRule,
  saveQuickAdd,
  setDebtPlan,
  setDebtSchedule,
  setNotificationSetting,
  undoQuickAdd,
  updateDebt,
  updateGoal,
  updateRecurringRule,
} from './api.js';

const WS_ID = '11111111-1111-4111-8111-111111111111';
const WALLET_ID = '22222222-2222-4222-8222-222222222222';
const CAT_ID = '33333333-3333-4333-8333-333333333333';
const TX_ID = '44444444-4444-4444-8444-444444444444';

describe('api client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('decodes workspace list, transaction list, and overview money strings to bigint', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '35000',
                transactions: [
                  {
                    id: TX_ID,
                    kind: 'expense',
                    amount: '35000',
                    walletId: WALLET_ID,
                    toWalletId: null,
                    categoryId: CAT_ID,
                    occurredAt: '2026-11-26T08:15:00+07:00',
                    title: 'Highlands Coffee',
                    note: null,
                    split: null,
                    source: 'manual',
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            totalAssets: '-50000',
            monthIncome: '0',
            monthExpense: '50000',
            todayTransactions: [],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const workspaces = await fetchWorkspaces();
    expect(workspaces[0]?.id).toBe(WS_ID);

    const list = await fetchTransactions(WS_ID, {
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(list.days[0]?.expense).toBe(35_000n);
    expect(list.days[0]?.transactions[0]?.title).toBe('Highlands Coffee');
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `/api/workspaces/${WS_ID}/transactions?from=2026-11-01&to=2026-11-30`,
    );

    const overview = await fetchOverview(WS_ID);
    expect(overview.totalAssets).toBe(-50_000n);
    expect(overview.monthExpense).toBe(50_000n);
  });

  it('reads the overview insights, with sums past the cap of one entry', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          month: '2026-11',
          assets: [{ month: '2026-11', total: '-1999999999999998' }],
          cashFlow: [
            { month: '2026-11', income: '1999999999999998', expense: '0' },
          ],
          changes: { total: null, wallets: [] },
          trends: { debt: [{ month: '2026-11', owed: '0' }], budget: [] },
          income: {
            total: '1999999999999998',
            previousTotal: '0',
            categories: [],
          },
          spending: { total: '0', previousTotal: '0', categories: [] },
          upcoming: { payments: [], total: '0' },
          suggestions: [],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const insights = await fetchOverviewInsights(WS_ID);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/workspaces/${WS_ID}/overview/insights`,
    );
    expect(insights.assets[0]?.total).toBe(-1_999_999_999_999_998n);
    expect(insights.income.total).toBe(1_999_999_999_999_998n);
  });

  it('encodes bigint money to canonical digit strings on POST', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: TX_ID,
          kind: 'expense',
          amount: '35000',
          walletId: WALLET_ID,
          toWalletId: null,
          categoryId: CAT_ID,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Cà phê',
          note: null,
          split: null,
          source: 'manual',
        }),
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const created = await createTransaction(WS_ID, {
      kind: 'expense',
      amount: 35_000n,
      walletId: WALLET_ID,
      categoryId: CAT_ID,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê',
    });

    expect(created.amount).toBe(35_000n);
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.amount).toBe('35000');
    expect(body.title).toBe('Cà phê');
  });

  it('maps API error codes to Vietnamese messages and preserves validation details', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'VALIDATION_FAILED',
          message: 'Request validation failed',
          details: [{ path: ['title'], message: 'Too big' }],
        }),
        { status: 400 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchWorkspaces()).rejects.toMatchObject({
      name: 'ApiRequestError',
      status: 400,
      code: 'VALIDATION_FAILED',
      userMessage: 'Vui lòng kiểm tra lại thông tin vừa nhập.',
      details: [{ path: ['title'], message: 'Too big' }],
    } satisfies Partial<ApiRequestError>);
  });

  it('parses, saves, and undoes quick add with money as digit strings', async () => {
    const parseWire = {
      id: TX_ID,
      items: [
        {
          text: 'cf 35k',
          parsed: {
            kind: 'expense',
            amount: '35000',
            merchant: 'cf',
            categoryId: null,
            walletId: WALLET_ID,
            occurredAt: '2026-11-28',
            split: null,
            confidence: 0,
            question: null,
          },
        },
      ],
      provider: { id: TX_ID, name: 'Claude' },
      attempts: [],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(parseWire), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ transactions: [] }), { status: 201 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    const parse = await parseQuickAdd(WS_ID, 'cf 35k');
    expect(parse.items[0]?.parsed.amount).toBe(35_000n);

    await saveQuickAdd(WS_ID, parse.id, {
      learn: false,
      items: [
        {
          index: 0,
          option: null,
          kind: 'expense',
          amount: 105_000n,
          title: 'cf',
          categoryId: CAT_ID,
          walletId: WALLET_ID,
          occurredAt: '2026-11-28',
          split: { totalAmount: 420_000n, peopleCount: 4 },
        },
      ],
    });
    await expect(undoQuickAdd(WS_ID, parse.id)).resolves.toBeUndefined();

    const base = `/api/workspaces/${WS_ID}/quick-add/parses`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [base, 'POST'],
      [`${base}/${TX_ID}/save`, 'POST'],
      [`${base}/${TX_ID}/undo`, 'POST'],
    ]);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body as string)).toEqual({
      text: 'cf 35k',
    });
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body as string)).toEqual({
      learn: false,
      items: [
        {
          index: 0,
          option: null,
          kind: 'expense',
          amount: '105000',
          title: 'cf',
          categoryId: CAT_ID,
          walletId: WALLET_ID,
          occurredAt: '2026-11-28',
          split: { totalAmount: '420000', peopleCount: 4 },
        },
      ],
    });
  });

  it('lists, confirms, and discards pending items', async () => {
    const pendingWire = {
      parseId: TX_ID,
      index: 1,
      option: null,
      kind: 'expense',
      amount: '420000',
      title: 'lẩu',
      categoryId: null,
      walletId: null,
      occurredAt: '2026-11-28',
      split: null,
      text: 'lẩu 420k',
      parsed: {
        kind: 'expense',
        amount: '420000',
        merchant: 'lẩu',
        categoryId: null,
        walletId: WALLET_ID,
        occurredAt: '2026-11-28',
        split: null,
        confidence: 0,
        question: null,
      },
      createdAt: '2026-11-28T03:00:00.000Z',
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [pendingWire] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ transactions: [] }), { status: 201 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'NOT_FOUND' }), { status: 404 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const items = await fetchPendingItems(WS_ID);
    expect(items[0]?.amount).toBe(420_000n);
    await confirmPendingItem(WS_ID, TX_ID, 1, {
      option: null,
      kind: 'expense',
      amount: 105_000n,
      title: 'lẩu',
      categoryId: CAT_ID,
      walletId: WALLET_ID,
      occurredAt: '2026-11-28',
      split: { totalAmount: 420_000n, peopleCount: 4 },
    });
    await expect(discardPendingItem(WS_ID, TX_ID, 1)).resolves.toBeUndefined();
    await expect(discardPendingItem(WS_ID, TX_ID, 1)).rejects.toMatchObject({
      status: 404,
    });

    const base = `/api/workspaces/${WS_ID}/quick-add/parses`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [`${base}/pending`, 'GET'],
      [`${base}/${TX_ID}/pending/1/confirm`, 'POST'],
      [`${base}/${TX_ID}/pending/1`, 'DELETE'],
      [`${base}/${TX_ID}/pending/1`, 'DELETE'],
    ]);
    expect(
      JSON.parse(fetchMock.mock.calls[1]![1].body as string),
    ).toMatchObject({
      amount: '105000',
      split: { totalAmount: '420000', peopleCount: 4 },
    });
    expect(fetchMock.mock.calls.every((call) => call[1].signal)).toBe(true);
  });

  it('reads the debts view and decodes totals past the cap of one entry', async () => {
    const total = '1999999999999998';
    const result = {
      order: [],
      debtFreeMonth: null,
      months: null,
      totalInterest: null,
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          debts: [],
          totals: { owed: total, minPayment: total, paidThisMonth: '0' },
          plan: { strategy: 'avalanche', extraAmount: '500000' },
          strategies: { avalanche: result, snowball: result },
          projection: [{ month: '2026-11', owed: total }],
          monthsWithoutExtra: null,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = await fetchDebts(WS_ID);

    expect(view.totals.owed).toBe(1_999_999_999_999_998n);
    expect(view.plan.extraAmount).toBe(500_000n);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/workspaces/${WS_ID}/debts`);
    expect(fetchMock.mock.calls[0]![1].signal).toBeDefined();
  });

  it('reads the goals view and decodes totals past the cap of one entry', async () => {
    const total = '1999999999999998';
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          emergency: null,
          goals: [],
          totals: {
            saved: `-${total}`,
            count: 0,
            autoMonthly: total,
            autoCount: 0,
          },
          basis: { periods: [], average: null },
          recent: [],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = await fetchGoals(WS_ID);

    expect(view.totals.saved).toBe(-1_999_999_999_999_998n);
    expect(view.totals.autoMonthly).toBe(1_999_999_999_999_998n);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/workspaces/${WS_ID}/goals`);
    expect(fetchMock.mock.calls[0]![1].signal).toBeDefined();
  });

  it('calls each goal write route with its encoded money', async () => {
    const view = () =>
      new Response(
        JSON.stringify({
          emergency: null,
          goals: [],
          totals: { saved: '0', count: 0, autoMonthly: '0', autoCount: 0 },
          basis: { periods: [], average: null },
          recent: [],
        }),
        { status: 200 },
      );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await createGoal(WS_ID, {
      kind: 'emergency',
      months: 6,
      newWallet: { name: 'Quỹ', type: 'bank', openingBalance: 0n },
      auto: { enabled: true, amount: 5_000n, day: 5, walletId: WALLET_ID },
    });
    await updateGoal(WS_ID, TX_ID, { target: 15_000_000n });
    await contributeToGoal(WS_ID, TX_ID, {
      direction: 'out',
      amount: 1_000n,
      walletId: WALLET_ID,
    });
    await expect(deleteGoal(WS_ID, TX_ID)).resolves.toBeUndefined();

    const base = `/api/workspaces/${WS_ID}/goals`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [base, 'POST'],
      [`${base}/${TX_ID}`, 'PATCH'],
      [`${base}/${TX_ID}/contributions`, 'POST'],
      [`${base}/${TX_ID}`, 'DELETE'],
    ]);
    const bodyOf = (index: number) =>
      JSON.parse(fetchMock.mock.calls[index]![1].body as string) as unknown;
    expect(bodyOf(0)).toMatchObject({
      newWallet: { openingBalance: '0' },
      auto: { amount: '5000' },
    });
    expect(bodyOf(1)).toEqual({ target: '15000000' });
    expect(bodyOf(2)).toMatchObject({ amount: '1000', direction: 'out' });
    expect(fetchMock.mock.calls.every((call) => call[1].signal)).toBe(true);
  });

  it('calls the notification routes and decodes their money', async () => {
    const list = () =>
      new Response(
        JSON.stringify({
          notifications: [
            {
              id: TX_ID,
              payload: {
                type: 'debt_due',
                debtId: CAT_ID,
                debtName: 'VIB',
                kind: 'credit_card',
                dueOn: '2026-12-05',
                amount: '1999999999999998',
              },
              createdAt: '2026-12-02T01:00:00.000Z',
              read: false,
            },
          ],
          unread: 1,
        }),
        { status: 200 },
      );
    const settings = () =>
      new Response(
        JSON.stringify({
          settings: [{ type: 'debt_due', inApp: true, email: false }],
        }),
        { status: 200 },
      );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(list())
      .mockResolvedValueOnce(list())
      .mockResolvedValueOnce(settings())
      .mockResolvedValueOnce(settings());
    vi.stubGlobal('fetch', fetchMock);

    const read = await fetchNotifications(WS_ID);
    await markNotificationsRead(WS_ID);
    await fetchNotificationSettings(WS_ID);
    await setNotificationSetting(WS_ID, 'debt_due', {
      inApp: true,
      email: false,
    });

    expect(read.notifications[0]!.payload).toMatchObject({
      amount: 1_999_999_999_999_998n,
    });
    const base = `/api/workspaces/${WS_ID}`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [`${base}/notifications`, 'GET'],
      [`${base}/notifications/read`, 'POST'],
      [`${base}/notification-settings`, 'GET'],
      [`${base}/notification-settings/debt_due`, 'PUT'],
    ]);
    expect(JSON.parse(fetchMock.mock.calls[3]![1].body as string)).toEqual({
      inApp: true,
      email: false,
    });
    expect(fetchMock.mock.calls.every((call) => call[1].signal)).toBe(true);
  });

  it('calls each debt write route with its encoded money', async () => {
    const result = {
      order: [],
      debtFreeMonth: null,
      months: null,
      totalInterest: null,
    };
    const view = () =>
      new Response(
        JSON.stringify({
          debts: [],
          totals: { owed: '0', minPayment: '0', paidThisMonth: '0' },
          plan: { strategy: 'avalanche', extraAmount: '0' },
          strategies: { avalanche: result, snowball: result },
          projection: [],
          monthsWithoutExtra: null,
        }),
        { status: 200 },
      );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await createDebt(WS_ID, {
      kind: 'credit_card',
      name: 'Thẻ',
      icon: 'card',
      aprBps: 2800,
      owed: 0n,
      minPayment: 640_000n,
      statementDay: 20,
      dueDay: 5,
      newWallet: { name: 'VIB', creditLimit: 30_000_000n },
    });
    await updateDebt(WS_ID, TX_ID, { owed: 15_000_000n, dueDay: null });
    await payDebt(WS_ID, TX_ID, {
      amount: 1_000n,
      walletId: WALLET_ID,
      categoryId: CAT_ID,
    });
    await setDebtPlan(WS_ID, { strategy: 'snowball', extraAmount: 500_000n });
    await setDebtSchedule(WS_ID, TX_ID, {
      entries: [{ dueOn: '2027-01-10', amount: 941_700n }],
    });
    await expect(deleteDebt(WS_ID, TX_ID)).resolves.toBeUndefined();

    const base = `/api/workspaces/${WS_ID}/debts`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [base, 'POST'],
      [`${base}/${TX_ID}`, 'PATCH'],
      [`${base}/${TX_ID}/payments`, 'POST'],
      [`${base}/plan`, 'PUT'],
      [`${base}/${TX_ID}/schedule`, 'PUT'],
      [`${base}/${TX_ID}`, 'DELETE'],
    ]);
    const bodyOf = (index: number) =>
      JSON.parse(fetchMock.mock.calls[index]![1].body as string) as unknown;
    expect(bodyOf(0)).toMatchObject({
      owed: '0',
      minPayment: '640000',
      aprBps: 2800,
      newWallet: { creditLimit: '30000000' },
    });
    expect(bodyOf(1)).toEqual({ owed: '15000000', dueDay: null });
    expect(bodyOf(2)).toMatchObject({ amount: '1000', categoryId: CAT_ID });
    expect(bodyOf(3)).toEqual({ strategy: 'snowball', extraAmount: '500000' });
    expect(bodyOf(4)).toEqual({
      entries: [{ dueOn: '2027-01-10', amount: '941700' }],
    });
    expect(fetchMock.mock.calls.every((call) => call[1].signal)).toBe(true);
  });

  it('calls each recurring rule route and decodes the rules', async () => {
    const wire = {
      id: TX_ID,
      kind: 'expense',
      amount: '7000000',
      walletId: WALLET_ID,
      categoryId: CAT_ID,
      title: 'Tiền nhà',
      note: null,
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
      startsOn: '2026-12-01',
      nextRunOn: '2026-12-05',
      status: 'active',
      pausedAt: null,
      pauseReason: null,
    };
    const rule = () => new Response(JSON.stringify(wire), { status: 200 });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ rules: [wire] }), { status: 200 }),
      )
      .mockResolvedValueOnce(rule())
      .mockResolvedValueOnce(rule())
      .mockResolvedValueOnce(rule())
      .mockResolvedValueOnce(rule())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    const rules = await fetchRecurringRules(WS_ID);
    expect(rules[0]?.amount).toBe(7_000_000n);
    await createRecurringRule(WS_ID, {
      kind: 'expense',
      amount: 7_000_000n,
      walletId: WALLET_ID,
      categoryId: CAT_ID,
      title: 'Tiền nhà',
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
      startsOn: '2026-12-01',
    });
    await updateRecurringRule(WS_ID, TX_ID, {
      amount: 7_500_000n,
      title: null,
    });
    await pauseRecurringRule(WS_ID, TX_ID);
    await resumeRecurringRule(WS_ID, TX_ID);
    await expect(deleteRecurringRule(WS_ID, TX_ID)).resolves.toBeUndefined();

    const base = `/api/workspaces/${WS_ID}/recurring-rules`;
    expect(
      fetchMock.mock.calls.map((call) => [call[0], call[1].method]),
    ).toEqual([
      [base, 'GET'],
      [base, 'POST'],
      [`${base}/${TX_ID}`, 'PATCH'],
      [`${base}/${TX_ID}/pause`, 'POST'],
      [`${base}/${TX_ID}/resume`, 'POST'],
      [`${base}/${TX_ID}`, 'DELETE'],
    ]);
    expect(
      JSON.parse(fetchMock.mock.calls[1]![1].body as string),
    ).toMatchObject({ amount: '7000000', rrule: 'FREQ=MONTHLY;BYMONTHDAY=5' });
    expect(JSON.parse(fetchMock.mock.calls[2]![1].body as string)).toEqual({
      amount: '7500000',
      title: null,
    });
    expect(fetchMock.mock.calls.every((call) => call[1].signal)).toBe(true);
  });

  it.each(['the deadline', 'the caller'])(
    'stops the pending list at %s when a caller signal is present',
    async (stopper) => {
      const deadline = new AbortController();
      const caller = new AbortController();
      const timeout = vi
        .spyOn(AbortSignal, 'timeout')
        .mockReturnValue(deadline.signal);
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_url: string, init: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init.signal?.addEventListener('abort', () =>
                reject(init.signal!.reason),
              );
            }),
        ),
      );

      const read = fetchPendingItems(WS_ID, { signal: caller.signal });
      const settled = expect(read).rejects.toBeDefined();
      (stopper === 'the deadline' ? deadline : caller).abort(
        new DOMException('stop', 'AbortError'),
      );

      await settled;
      expect(timeout).toHaveBeenCalledWith(20_000);
      timeout.mockRestore();
    },
  );
});

describe('the message of an API error (ADR-090)', () => {
  afterEach(() => keepLanguageInEffect('vi'));

  it.each([
    ['vi', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'],
    ['en', 'Your session has expired. Please sign in again.'],
  ] as const)('is in the language in effect, %s', (language, message) => {
    keepLanguageInEffect(language);

    expect(new ApiRequestError(401, 'UNAUTHORIZED').userMessage).toBe(message);
  });
});
