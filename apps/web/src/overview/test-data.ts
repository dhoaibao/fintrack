/**
 * For the tests of S01: the figures of the artboards as the API gives them, and
 * a fetch that answers with them.
 */
import type {
  BudgetBucketView,
  BudgetView,
  GoalsView,
  Overview,
  OverviewInsights,
  Transaction,
  TransactionList,
} from '@fintrack/shared';
import { vi } from 'vitest';
import { fund, id, sinking } from '../goals/test-data.js';

import { sampleView } from '../debts/test-data.js';

export const WS_ID = '11111111-1111-4111-8111-111111111111';
export const CASH_ID = '22222222-2222-4222-8222-222222222222';
export const BANK_ID = '22222222-2222-4222-8222-222222222223';
export const DEBT_ID = id(700);
export const RULE_ID = id(701);
/** Thursday 26/11/2026, 09:00 on the workspace's clock. */
export const NOW = new Date('2026-11-26T02:00:00Z');

const category = (
  n: number,
  name: string,
  kind: 'expense' | 'income' = 'expense',
  parentId: string | null = null,
) => ({
  id: id(100 + n),
  parentId,
  name,
  kind,
  icon: 'utensils',
  colorToken: 'blue' as const,
});

export const FOOD = category(1, 'Ăn uống');
export const BILLS = category(2, 'Hóa đơn');
export const SHOPPING = category(3, 'Mua sắm');
export const FUN = category(4, 'Giải trí');
export const TRAVEL = category(5, 'Di chuyển');
export const STUDY = category(6, 'Học tập');
export const HEALTH = category(7, 'Sức khỏe');
export const OTHER = category(8, 'Khác');
export const COFFEE = category(9, 'Cà phê', 'expense', FOOD.id);
export const SALARY = category(10, 'Lương', 'income');

export const CATEGORIES = [
  FOOD,
  BILLS,
  SHOPPING,
  FUN,
  TRAVEL,
  STUDY,
  HEALTH,
  OTHER,
  COFFEE,
  SALARY,
];

export function row(
  n: number,
  changes: Partial<Transaction> = {},
): Transaction {
  return {
    id: id(500 + n),
    kind: 'expense',
    amount: 35_000n,
    walletId: CASH_ID,
    toWalletId: null,
    categoryId: COFFEE.id,
    occurredAt: '2026-11-26T08:15:00+07:00',
    title: 'Highlands Coffee',
    note: null,
    split: null,
    source: 'quick_add',
    ...changes,
  };
}

export const SALARY_ROW = row(2, {
  kind: 'income',
  amount: 28_000_000n,
  walletId: BANK_ID,
  categoryId: SALARY.id,
  occurredAt: '2026-11-25T09:00:00+07:00',
  title: 'Lương tháng 11',
  source: 'recurring',
});

export const OVERVIEW: Overview = {
  totalAssets: 186_400_000n,
  monthIncome: 32_000_000n,
  monthExpense: 17_440_000n,
  todayTransactions: [row(1)],
};

export const EARLIER: TransactionList = {
  days: [
    {
      date: '2026-11-26',
      income: 0n,
      expense: 35_000n,
      transactions: [row(1)],
    },
    {
      date: '2026-11-25',
      income: 28_000_000n,
      expense: 0n,
      transactions: [SALARY_ROW],
    },
  ],
};

const spent = (of: { id: string; name: string }, amount: bigint) => ({
  categoryId: of.id,
  name: of.name,
  amount,
});

export const INSIGHTS: OverviewInsights = {
  month: '2026-11',
  assets: [
    '2025-12',
    '2026-01',
    '2026-02',
    '2026-03',
    '2026-04',
    '2026-05',
    '2026-06',
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
  ].map((month, index) => ({
    month,
    total: [
      142_000_000n,
      148_300_000n,
      145_900_000n,
      151_200_000n,
      155_800_000n,
      158_100_000n,
      163_400_000n,
      166_000_000n,
      171_500_000n,
      175_200_000n,
      178_900_000n,
      186_400_000n,
    ][index]!,
  })),
  cashFlow: (
    [
      ['2025-12', 25, 15_000_000n],
      ['2026-01', 25, 15_000_000n],
      ['2026-02', 25, 15_000_000n],
      ['2026-03', 25, 15_000_000n],
      ['2026-04', 25, 15_000_000n],
      ['2026-05', 25, 15_000_000n],
      ['2026-06', 28, 20_000_000n],
      ['2026-07', 29, 21_000_000n],
      ['2026-08', 30, 19_000_000n],
      ['2026-09', 31, 22_000_000n],
      ['2026-10', 30, 20_560_000n],
      ['2026-11', 32, 17_440_000n],
    ] as const
  ).map(([month, millions, expense]) => ({
    month,
    income: BigInt(millions) * 1_000_000n,
    expense,
  })),
  changes: {
    total: { day: '2026-10-26', previous: 180_250_000n, amount: 6_150_000n },
    wallets: [
      { walletId: CASH_ID, amount: -782_000n },
      { walletId: BANK_ID, amount: 12_400_000n },
    ],
  },
  trends: {
    debt: (
      [
        ['2026-06', 40_000_000n],
        ['2026-07', 38_500_000n],
        ['2026-08', 37_000_000n],
        ['2026-09', 35_500_000n],
        ['2026-10', 34_000_000n],
        ['2026-11', 29_200_000n],
      ] as const
    ).map(([month, owed]) => ({ month, owed })),
    budget: (
      [
        ['2026-06-01', 3_000_000n],
        ['2026-07-01', 1_200_000n],
        ['2026-08-01', 4_100_000n],
        ['2026-09-01', 2_000_000n],
        ['2026-10-01', 2_600_000n],
        ['2026-11-01', 2_560_000n],
      ] as const
    ).map(([start, left]) => ({ start, left })),
  },
  income: {
    total: 32_000_000n,
    previousTotal: 27_500_000n,
    categories: [
      spent(SALARY, 28_000_000n),
      { categoryId: id(120), name: 'Freelance', amount: 2_500_000n },
      { categoryId: id(121), name: 'Thưởng', amount: 1_000_000n },
      { categoryId: id(122), name: 'Thu nhập khác', amount: 500_000n },
    ],
  },
  spending: {
    total: 17_440_000n,
    previousTotal: 18_560_000n,
    categories: [
      { ...spent(FOOD, 5_200_000n), previous: 4_800_000n },
      { ...spent(BILLS, 3_100_000n), previous: 2_400_000n },
      { ...spent(SHOPPING, 2_400_000n), previous: 3_000_000n },
      { ...spent(FUN, 1_900_000n), previous: 1_900_000n },
      { ...spent(TRAVEL, 1_600_000n), previous: 2_200_000n },
      { ...spent(STUDY, 1_150_000n), previous: 0n },
      { ...spent(HEALTH, 1_090_000n), previous: 1_090_000n },
      { ...spent(OTHER, 1_000_000n), previous: 3_170_000n },
    ],
  },
  upcoming: {
    payments: [
      {
        type: 'recurring',
        id: RULE_ID,
        name: 'Netflix',
        dueOn: '2026-12-02',
        amount: 260_000n,
      },
      {
        type: 'debt',
        id: DEBT_ID,
        name: 'Thẻ VIB',
        dueOn: '2026-12-05',
        amount: 6_420_000n,
      },
    ],
    total: 6_680_000n,
  },
  suggestions: [
    {
      type: 'debt_due',
      key: `debt_due:${DEBT_ID}:2026-11-28`,
      debtId: DEBT_ID,
      debtName: 'Thẻ VIB',
      kind: 'credit_card',
      dueOn: '2026-11-28',
      amount: 6_420_000n,
    },
    {
      type: 'category_up',
      key: `category_up:${COFFEE.id}:2026-11-01`,
      categoryId: COFFEE.id,
      categoryName: 'Cà phê',
      spent: 1_240_000n,
      average: 900_000n,
      percent: 37,
    },
  ],
};

export function bucket(
  n: number,
  key: string,
  name: string,
  limit: bigint,
  spentAmount: bigint,
  changes: Partial<BudgetBucketView> = {},
): BudgetBucketView {
  return {
    id: id(600 + n),
    parentId: null,
    key,
    role: 'group',
    name,
    shareBps: 1000,
    limit,
    spent: spentAmount,
    expected: 0n,
    status: 'on_pace',
    ...changes,
  };
}

export const BUDGET: BudgetView = {
  plan: { method: 'jars', revision: 1 },
  period: { start: '2026-11-01', end: '2026-11-30' },
  pace: { elapsedDays: 26, totalDays: 30 },
  income: {
    total: 32_000_000n,
    provisionalFrom: null,
    transactions: [
      {
        id: id(900),
        title: 'Lương tháng 11',
        categoryId: SALARY.id,
        day: '2026-11-05',
        amount: 32_000_000n,
        included: true,
      },
    ],
  },
  buckets: [
    bucket(1, 'essentials', 'Thiết yếu', 17_600_000n, 12_980_000n),
    bucket(2, 'savings', 'Tiết kiệm', 3_200_000n, 3_200_000n, {
      status: null,
    }),
    bucket(3, 'education', 'Giáo dục', 3_200_000n, 1_150_000n),
    bucket(4, 'enjoyment', 'Hưởng thụ', 3_200_000n, 2_890_000n),
    bucket(5, 'freedom', 'Tự do tài chính', 3_200_000n, 1_000_000n, {
      status: null,
    }),
    bucket(6, 'giving', 'Cho đi', 1_600_000n, 1_700_000n, {
      status: 'over_plan',
    }),
    bucket(7, 'coffee', 'Cà phê', 800_000n, 100_000n, {
      parentId: id(601),
      role: 'bucket',
    }),
  ],
  mapping: [],
  unmapped: [],
  unassigned: 0n,
  spentTotal: 17_440_000n,
  setAside: 0n,
};

export const NO_PLAN: BudgetView = {
  ...BUDGET,
  plan: null,
  buckets: [],
};

export const GOALS: GoalsView = {
  emergency: fund(),
  goals: [
    sinking(1),
    sinking(2, {
      name: 'Laptop mới',
      saved: 12_000_000n,
      target: 35_000_000n,
      deadline: '2027-09',
      percent: 34,
      neededPerMonth: 2_300_000n,
      status: 'on_track',
    }),
    sinking(3, { name: 'Du lịch' }),
  ],
  totals: {
    saved: 82_500_000n,
    count: 4,
    autoMonthly: 0n,
    autoCount: 0,
  },
  basis: { periods: [], average: null },
  recent: [],
};

export const NO_GOALS: GoalsView = {
  ...GOALS,
  emergency: null,
  goals: [],
  totals: { saved: 0n, count: 0, autoMonthly: 0n, autoCount: 0 },
};

/** Money travels as digits, so a bigint is written as its text. */
export function json(body: unknown, status = 200): Response {
  return new Response(
    JSON.stringify(body, (_, value: unknown) =>
      typeof value === 'bigint' ? value.toString() : value,
    ),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

export type Answer = unknown | (() => Response | Promise<Response>);

export interface Answers {
  overview?: Answer;
  insights?: Answer;
  budget?: Answer;
  goals?: Answer;
  transactions?: Answer;
  debts?: Answer;
  wallets?: Answer;
  /** The getting-started read; by default the workspace has a transaction. */
  gettingStarted?: Answer;
  aiProviders?: Answer;
}

export const WALLETS = {
  wallets: [
    {
      id: CASH_ID,
      type: 'cash',
      name: 'Tiền mặt',
      openingBalance: 0n,
      creditLimit: null,
      balance: 1_000_000n,
    },
    {
      id: BANK_ID,
      type: 'bank',
      name: 'Vietcombank',
      openingBalance: 0n,
      creditLimit: null,
      balance: 185_400_000n,
    },
  ],
};

/**
 * A fetch with the artboard's figures; an answer of its own replaces one read,
 * and a function stands for a read that fails or never ends.
 */
export function overviewFetch(answers: Answers = {}) {
  const base = `/api/workspaces/${WS_ID}`;
  const all: Required<Answers> = {
    overview: OVERVIEW,
    insights: INSIGHTS,
    budget: BUDGET,
    goals: GOALS,
    transactions: EARLIER,
    debts: sampleView(),
    wallets: WALLETS,
    // With the plan of BUDGET these keep the getting-started card away.
    gettingStarted: { transaction: true },
    aiProviders: { providers: [] },
    ...answers,
  };
  const reply = (answer: Answer) =>
    typeof answer === 'function'
      ? (answer as () => Response | Promise<Response>)()
      : json(answer);

  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url === '/api/workspaces') {
      return json({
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
      });
    }
    if (url === `${base}/wallets`) return reply(all.wallets);
    if (url === `${base}/categories`) {
      return json({ categories: CATEGORIES });
    }
    if (url === `${base}/overview`) return reply(all.overview);
    if (url === `${base}/overview/insights`) return reply(all.insights);
    if (url === `${base}/overview/getting-started`) {
      return reply(all.gettingStarted);
    }
    if (url === `${base}/ai-providers`) return reply(all.aiProviders);
    if (url.startsWith(`${base}/budget`)) return reply(all.budget);
    if (url === `${base}/goals`) return reply(all.goals);
    if (url === `${base}/debts`) return reply(all.debts);
    if (url.startsWith(`${base}/transactions`)) {
      return reply(all.transactions);
    }
    return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
  });
}

/** A viewport of a phone, for `matchMedia`. */
export function phoneMedia() {
  return (query: string) => ({
    // The shell and the overview ask for 767px, older screens for 1023px.
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
