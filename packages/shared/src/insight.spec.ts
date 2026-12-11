import { describe, expect, it } from 'vitest';
import {
  assetSeries,
  cashFlowSeries,
  categoryUp,
  firstAssetMonth,
  isUpcoming,
  lastDayOf,
  previousSpan,
  suggestionsOf,
  trendMonths,
  type SuggestionInput,
} from './insight.js';
import type { BudgetBucketView, BudgetView } from './schemas/budget.js';
import type { Goal } from './schemas/goal.js';
import { overviewSchema } from './schemas/overview.js';

const ID = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('the assets series', () => {
  it('starts 11 months back, and never before the workspace', () => {
    expect(firstAssetMonth('2024-01', '2026-11')).toBe('2025-12');
    expect(firstAssetMonth('2026-08', '2026-11')).toBe('2026-08');
    expect(firstAssetMonth('2026-11', '2026-11')).toBe('2026-11');
    expect(firstAssetMonth('2026-12', '2026-11')).toBe('2026-11');
  });

  it('adds each month to the base, and ends on what is held now', () => {
    const series = assetSeries({
      first: '2026-08',
      month: '2026-11',
      base: 1_000n,
      netByMonth: new Map([
        ['2026-08', 500n],
        ['2026-10', -2_000n],
        // The month now is told by `now`, whatever the ledger says.
        ['2026-11', 99n],
      ]),
      now: -400n,
    });

    expect(series).toEqual([
      { month: '2026-08', total: 1_500n },
      { month: '2026-09', total: 1_500n },
      { month: '2026-10', total: -500n },
      { month: '2026-11', total: -400n },
    ]);
  });

  it('has one point in the first month', () => {
    expect(
      assetSeries({
        first: '2026-11',
        month: '2026-11',
        base: 5n,
        netByMonth: new Map(),
        now: 7n,
      }),
    ).toEqual([{ month: '2026-11', total: 7n }]);
  });
});

describe('the cash flow', () => {
  it('has every month in turn, with 0 where nothing was entered', () => {
    expect(
      cashFlowSeries({
        first: '2026-11',
        month: '2027-01',
        byMonth: new Map([
          ['2026-11', { income: 500n, expense: 20n }],
          ['2027-01', { income: 0n, expense: 7n }],
          // Before the first month, so in no entry.
          ['2026-10', { income: 9n, expense: 9n }],
        ]),
      }),
    ).toEqual([
      { month: '2026-11', income: 500n, expense: 20n },
      { month: '2026-12', income: 0n, expense: 0n },
      { month: '2027-01', income: 0n, expense: 7n },
    ]);
  });

  it('has one month in the first month', () => {
    expect(
      cashFlowSeries({
        first: '2026-11',
        month: '2026-11',
        byMonth: new Map(),
      }),
    ).toEqual([{ month: '2026-11', income: 0n, expense: 0n }]);
  });
});

describe('the months of the figure lines', () => {
  it('are the last six, none before the first', () => {
    expect(trendMonths('2025-01', '2026-02')).toEqual([
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    expect(trendMonths('2026-01', '2026-02')).toEqual(['2026-01', '2026-02']);
    expect(trendMonths('2026-02', '2026-02')).toEqual(['2026-02']);
  });

  it('end each on its last day', () => {
    expect(lastDayOf('2026-02')).toBe('2026-02-28');
    expect(lastDayOf('2028-02')).toBe('2028-02-29');
    expect(lastDayOf('2026-12')).toBe('2026-12-31');
  });
});

describe('the spans of the overview', () => {
  it('compares with the same days of the month before', () => {
    expect(previousSpan('2026-11-20')).toEqual({
      start: '2026-10-01',
      end: '2026-10-20',
    });
    expect(previousSpan('2027-03-31')).toEqual({
      start: '2027-02-01',
      end: '2027-02-28',
    });
    expect(previousSpan('2027-01-05')).toEqual({
      start: '2026-12-01',
      end: '2026-12-05',
    });
  });

  it('takes payments from today through 13 days later', () => {
    const upcoming = (day: string) => isUpcoming(day, '2026-11-30');
    expect(upcoming('2026-11-29')).toBe(false);
    expect(upcoming('2026-11-30')).toBe(true);
    expect(upcoming('2026-12-13')).toBe(true);
    expect(upcoming('2026-12-14')).toBe(false);
  });
});

const spending = (start: string, entries: [string, bigint][]) => ({
  start,
  byCategory: new Map(entries),
});

describe('a category that is up', () => {
  const past = [
    spending('2026-10-01', [['coffee', 1_000n]]),
    spending('2026-09-01', [['coffee', 1_000n]]),
    spending('2026-08-01', [['coffee', 700n]]),
  ];

  it('gives equal excesses to the smaller id, in either order', () => {
    const history = [
      spending('2026-10-01', [
        ['a', 1_000n],
        ['b', 1_000n],
      ]),
    ];
    const first = categoryUp(
      new Map([
        ['b', 2_000n],
        ['a', 2_000n],
      ]),
      history,
    );
    const second = categoryUp(
      new Map([
        ['a', 2_000n],
        ['b', 2_000n],
      ]),
      history,
    );
    expect(first?.categoryId).toBe('a');
    expect(second?.categoryId).toBe('a');
    // A larger excess still wins over a smaller id.
    expect(
      categoryUp(
        new Map([
          ['a', 2_000n],
          ['b', 2_500n],
        ]),
        history,
      )?.categoryId,
    ).toBe('b');
  });

  it('counts from exactly 30 percent above the average, without rounding it', () => {
    // The average is 900, and 130% of it is 1170.
    const at = (spent: bigint) =>
      categoryUp(new Map([['coffee', spent]]), past);
    expect(at(1_169n)).toBeNull();
    expect(at(1_170n)).toEqual({
      categoryId: 'coffee',
      spent: 1_170n,
      average: 900n,
      percent: 30,
    });
    expect(at(1_240n)!.percent).toBe(37);
  });

  it('takes the largest excess in đồng, not in percent', () => {
    const found = categoryUp(
      new Map([
        ['coffee', 100n],
        ['rent', 1_400n],
      ]),
      [
        spending('2026-10-01', [
          ['coffee', 10n],
          ['rent', 1_000n],
        ]),
      ],
    );
    expect(found!.categoryId).toBe('rent');
  });

  it('says nothing without a past period or without past spending', () => {
    expect(categoryUp(new Map([['coffee', 5n]]), [])).toBeNull();
    expect(categoryUp(new Map([['new', 5n]]), past)).toBeNull();
  });
});

function bucket(changes: Partial<BudgetBucketView>): BudgetBucketView {
  return {
    id: ID(1),
    parentId: null,
    key: 'essentials',
    role: 'group',
    name: 'Thiết yếu',
    shareBps: 5500,
    limit: 1_000n,
    spent: 900n,
    expected: 500n,
    status: 'ahead_of_pace',
    ...changes,
  };
}

const budget = (buckets: BudgetBucketView[]): BudgetView => ({
  plan: {
    method: 'jars',
    status: 'active',
    income: 10_000n,
    startDay: 1,
    revision: 1,
  },
  period: { start: '2026-11-01', end: '2026-11-30' },
  pace: { elapsedDays: 20, totalDays: 30 },
  buckets,
  mapping: [],
  unmapped: [],
  unassigned: 0n,
  spentTotal: 0n,
  setAside: 0n,
  salarySuggestion: null,
  closedAt: null,
});

function goal(n: number, changes: Partial<Goal>): Goal {
  return {
    id: ID(50 + n),
    kind: 'sinking',
    name: `Goal ${n}`,
    icon: 'gift',
    walletId: ID(60 + n),
    saved: 100n,
    target: 1_000n,
    deadline: '2027-01',
    months: null,
    percent: 10,
    auto: null,
    neededPerMonth: 450n,
    status: 'behind',
    projectedMonth: null,
    monthsLate: null,
    runwayTenths: null,
    ...changes,
  };
}

const debt = (n: number, dueOn: string, paid = false, amount = 10n) => ({
  debtId: ID(70 + n),
  name: `Debt ${n}`,
  kind: 'installment' as const,
  dueOn,
  amount,
  paid,
});

function input(changes: Partial<SuggestionInput> = {}): SuggestionInput {
  return {
    today: '2026-11-20',
    debts: [],
    budget: budget([]),
    goals: [],
    period: spending('2026-11-01', []),
    past: [],
    categoryName: () => 'Cà phê',
    ...changes,
  };
}

describe('the suggestions', () => {
  it('give one of each rule that is met, in their order', () => {
    const found = suggestionsOf(
      input({
        debts: [
          debt(1, '2026-11-23'),
          debt(2, '2026-11-21'),
          debt(3, '2026-11-20', true),
          debt(4, '2026-11-20', false, 0n),
          debt(5, '2026-11-24'),
        ],
        budget: budget([
          bucket({ id: ID(1), spent: 900n }),
          bucket({ id: ID(2), name: 'Hưởng thụ', limit: 100n, spent: 99n }),
        ]),
        goals: [
          goal(1, { deadline: '2027-06' }),
          goal(2, { deadline: '2027-02' }),
          goal(3, { deadline: '2026-12', status: 'on_track' }),
        ],
        period: spending('2026-11-01', [[ID(80), 2_000n]]),
        past: [spending('2026-10-01', [[ID(80), 1_000n]])],
      }),
    );

    expect(found.map((each) => each.type)).toEqual([
      'debt_due',
      'bucket_high',
      'goal_behind',
      'category_up',
    ]);
    expect(found.map((each) => each.key)).toEqual([
      `debt_due:${ID(72)}:2026-11-21`,
      `bucket_high:${ID(2)}:2026-11-01`,
      `goal_behind:${ID(52)}:2026-11`,
      `category_up:${ID(80)}:2026-11-01`,
    ]);
    expect(found[1]).toMatchObject({ bucketName: 'Hưởng thụ', percent: 99 });
    expect(found[3]).toMatchObject({ percent: 100, categoryName: 'Cà phê' });
  });

  it('make one for a scheduled row inside the window, with its amount, and none outside', () => {
    const scheduled = debt(1, '2027-01-10', false, 941_700n);
    const on = (today: string) =>
      suggestionsOf(input({ today, debts: [scheduled] }));

    expect(on('2026-12-07')).toEqual([]);
    expect(on('2027-01-06')).toEqual([]);
    const found = on('2027-01-08');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      type: 'debt_due',
      key: `debt_due:${ID(71)}:2027-01-10`,
      dueOn: '2027-01-10',
      amount: 941_700n,
    });
  });

  it('are empty when no rule is met', () => {
    expect(suggestionsOf(input())).toEqual([]);
    expect(
      suggestionsOf(
        input({
          debts: [debt(1, '2026-11-24')],
          budget: budget([bucket({ spent: 850n })]),
          goals: [goal(1, { status: 'reached' })],
        }),
      ),
    ).toEqual([]);
  });

  it('leave out a category that has no name to say', () => {
    expect(
      suggestionsOf(
        input({
          period: spending('2026-11-01', [[ID(80), 2_000n]]),
          past: [spending('2026-10-01', [[ID(80), 1_000n]])],
          categoryName: () => undefined,
        }),
      ),
    ).toEqual([]);
  });
});

describe('the totals of /overview', () => {
  it('carry sums past the cap of one entry, and a negative total', () => {
    const total = '1999999999999998';

    const read = overviewSchema.parse({
      totalAssets: `-${total}`,
      monthIncome: total,
      monthExpense: '0',
      todayTransactions: [],
    });

    expect(read.totalAssets).toBe(-BigInt(total));
    expect(read.monthIncome).toBe(BigInt(total));
  });
});
