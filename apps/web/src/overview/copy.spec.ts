import { describe, expect, it } from 'vitest';
import {
  axisMonth,
  barHeight,
  dayIn,
  highestAmount,
  linePath,
  linePoints,
  monthTotals,
} from './chart.js';
import {
  categoryRise,
  compactMoney,
  debtComparison,
  monthComparison,
  savingsRate,
  totalChange,
  walletChange,
  daysLeftText,
  greeting,
  incomeBreakdown,
  jarState,
  periodText,
  spendingChange,
  upcomingLine,
} from './copy.js';
import { MAX_DISMISSED, readLayout } from './layout-store.js';
import {
  BUDGET,
  CATEGORIES,
  FOOD,
  HEALTH,
  OTHER,
  bucket,
} from './test-data.js';
import { categoryColors, categorySegments } from './visuals.js';

describe('the words of S01', () => {
  it.each([
    [0, 'Chào buổi sáng'],
    [11, 'Chào buổi sáng'],
    [12, 'Chào buổi chiều'],
    [17, 'Chào buổi chiều'],
    [18, 'Chào buổi tối'],
    [23, 'Chào buổi tối'],
  ])('greets at %i o’clock', (hour, text) => {
    expect(greeting(hour)).toBe(text);
  });

  it('writes a short amount, rounded to 10.000 ₫', () => {
    expect(compactMoney(999n)).toBe('999 ₫');
    expect(compactMoney(1_000n)).toBe('1k');
    expect(compactMoney(640_000n)).toBe('640k');
    expect(compactMoney(999_499n)).toBe('999k');
    expect(compactMoney(999_500n)).toBe('1 tr');
    expect(compactMoney(28_000_000n)).toBe('28 tr');
    expect(compactMoney(17_440_000n)).toBe('17,44 tr');
    expect(compactMoney(82_500_000n)).toBe('82,5 tr');
    expect(compactMoney(1_154_999n)).toBe('1,15 tr');
    expect(compactMoney(1_995_000n)).toBe('2 tr');
    expect(compactMoney(1_999_999_999_999_998n)).toBe('2.000.000.000 tr');
  });

  it('counts the days of the month after today', () => {
    expect(daysLeftText('2026-11-26')).toBe('còn 4 ngày');
    expect(daysLeftText('2026-11-30')).toBe('ngày cuối tháng');
    expect(daysLeftText('2028-02-28')).toBe('còn 1 ngày');
  });

  it('names up to three sources of income', () => {
    const source = (name: string, amount: bigint) => ({
      categoryId: name,
      name,
      amount,
    });
    expect(incomeBreakdown([])).toBe('');
    expect(
      incomeBreakdown([
        source('A', 3_000_000n),
        source('B', 2_000_000n),
        source('C', 1_000_000n),
      ]),
    ).toBe('A 3 tr · B 2 tr · C 1 tr');
  });

  it('calls a paced jar nearly used up only above 85%', () => {
    const pace = { elapsedDays: 30, totalDays: 30 };
    const state = (limit: bigint, spent: bigint) =>
      jarState(bucket(1, 'essentials', 'Thiết yếu', limit, spent), pace);
    expect(state(100n, 85n)).toMatchObject({
      percent: 85n,
      caption: 'còn lại để tiêu',
      urgent: false,
    });
    expect(state(1_000n, 851n).caption).toBe('sắp hết · ngày cuối tháng');
    expect(state(100n, 100n)).toMatchObject({ amount: 0n, urgent: true });
    expect(state(100n, 130n)).toMatchObject({
      percent: 130n,
      amount: 30n,
      caption: 'vượt kế hoạch',
    });
    expect(state(0n, 0n)).toMatchObject({
      percent: 0n,
      caption: 'chưa có hạn mức',
    });
    expect(state(0n, 5n).caption).toBe('vượt kế hoạch');
  });

  it('names a period by its month only when it is that month', () => {
    expect(periodText(BUDGET.period)).toBe('tháng 11');
    expect(periodText({ start: '2026-11-25', end: '2026-12-24' })).toBe(
      '25/11 – 24/12',
    );
  });

  it('compares spending with the month before', () => {
    expect(spendingChange(5n, 0n, '2026-11')).toBeNull();
    expect(spendingChange(112n, 100n, '2026-01')).toEqual({
      text: '+12% so với T12',
      lower: false,
    });
    expect(spendingChange(1_000n, 1_005n, '2026-11')).toEqual({
      text: 'Gần bằng T10',
      lower: false,
    });
    expect(spendingChange(0n, 100n, '2026-11')).toEqual({
      text: '−100% so với T10',
      lower: true,
    });
  });

  it('says when a payment is due', () => {
    const due = {
      type: 'debt' as const,
      id: 'a',
      name: 'Xe',
      amount: 1n,
      dueOn: '2026-11-26',
    };
    expect(upcomingLine(due, '2026-11-26')).toBe('Hạn hôm nay · 26/11');
    expect(upcomingLine(due, '2026-11-25')).toBe('Hạn 26/11 · còn 1 ngày');
  });
});

describe('the shape of the cash flow', () => {
  const months = [
    { month: '2026-10', income: 400n, expense: 100n },
    { month: '2026-11', income: 0n, expense: 1_000_000n },
  ];

  it('measures every bar against the highest one', () => {
    expect(highestAmount(months)).toBe(1_000_000n);
    expect(barHeight(1_000_000n, 1_000_000n)).toBe(100);
    expect(barHeight(250_000n, 1_000_000n)).toBe(25);
    expect(barHeight(0n, 0n)).toBe(0);
    expect(monthTotals(months)).toEqual({ income: 400n, expense: 1_000_100n });
    expect(axisMonth('2026-03')).toBe('T3');
  });

  it('says what was saved of the income, rounded down', () => {
    expect(savingsRate(0n, 5n)).toBeNull();
    expect(savingsRate(180n, 120n)).toEqual({ text: '33,3%', saved: true });
    expect(savingsRate(5n, 5n)).toEqual({ text: '0,0%', saved: true });
    expect(savingsRate(3n, 4n)).toEqual({ text: '−33,4%', saved: false });
    expect(savingsRate(10_000n, 10_001n)).toEqual({
      text: '−0,1%',
      saved: false,
    });
    expect(savingsRate(1n, 100n)).toEqual({ text: '−9.900,0%', saved: false });
  });
});

describe('what moved since earlier days', () => {
  it('writes the change of the total with its percent toward zero', () => {
    const change = (previous: bigint, amount: bigint) =>
      totalChange({ day: '2026-11-04', previous, amount });
    expect(change(8_000_000n, 200_000n)).toMatchObject({
      up: true,
      percent: '2,5%',
      since: 'so với 04/11',
    });
    expect(change(8_000_000n, 200_000n).amount).toMatch(/^\+200\.000\s₫$/);
    expect(change(300n, -1n)).toMatchObject({ up: false, percent: '0,3%' });
    expect(change(1n, 100n).percent).toBe('10.000,0%');
    expect(change(0n, 5n).percent).toBeNull();
    expect(change(-5n, 5n).percent).toBeNull();
    expect(change(5n, 0n).amount).toMatch(/^0\s₫$/);
  });

  it('writes the change of a wallet short', () => {
    expect(walletChange(12_400_000n)).toBe('+12,4 tr tháng này');
    expect(walletChange(-782_000n)).toBe('−782k tháng này');
    expect(walletChange(0n)).toMatch(/^0\s₫ tháng này$/);
  });

  it('compares a month with the same days of the one before', () => {
    expect(monthComparison(116n, 100n, '2026-01', 'up')).toEqual({
      chip: { up: true, text: '16%', good: true },
      words: 'so với T12',
    });
    expect(monthComparison(116n, 100n, '2026-11', 'down')?.chip?.good).toBe(
      false,
    );
    expect(monthComparison(0n, 100n, '2026-11', 'down')?.chip).toEqual({
      up: false,
      text: '100%',
      good: true,
    });
    expect(monthComparison(1_009n, 1_000n, '2026-11', 'up')).toEqual({
      chip: null,
      words: 'Gần bằng T10',
    });
    expect(monthComparison(5n, 0n, '2026-11', 'up')).toBeNull();
  });

  it('compares what is owed with the end of last month', () => {
    const owed = (...values: bigint[]) =>
      values.map((value) => ({ owed: value }));
    expect(debtComparison(owed(34_000_000n, 29_200_000n), '2026-11')).toEqual({
      chip: { up: false, text: '4,8 tr', good: true },
      words: 'so với T10',
    });
    expect(debtComparison(owed(0n, 5_000n), '2026-11')?.chip).toEqual({
      up: true,
      text: '5k',
      good: false,
    });
    expect(debtComparison(owed(7n, 7n), '2026-11')).toEqual({
      chip: null,
      words: 'Không đổi so với T10',
    });
    expect(debtComparison(owed(7n), '2026-11')).toBeNull();
  });

  it('lays a line from the lowest value to the highest', () => {
    expect(
      linePoints([5n, 10n, 0n]).map((point) => [point.x, point.y]),
    ).toEqual([
      [0, 15],
      [38, 4],
      [76, 26],
    ]);
    expect(linePath(linePoints([7n, 7n]))).toBe('M0.0 15.0 L76.0 15.0');
  });

  it('keeps a day inside its month', () => {
    expect(dayIn('2026-11', '2026-11-26')).toBe('2026-11-26');
    expect(dayIn('2026-11', '2026-12-01')).toBe('2026-11-30');
    expect(dayIn('2026-11', '2026-10-31')).toBe('2026-11-01');
  });
});

describe('the category that rose the most', () => {
  const spending = (name: string, previous: bigint, amount: bigint) => ({
    categoryId: name,
    name,
    previous,
    amount,
  });

  it('is the one with the largest rise in đồng, its percent rounded down', () => {
    expect(
      categoryRise(
        [
          // A larger percent on a smaller base.
          spending('Cà phê', 100n, 500n),
          spending('Hóa đơn', 2_400n, 3_100n),
          spending('Mua sắm', 3_000n, 2_000n),
          // Nothing to compare with.
          spending('Học tập', 0n, 9_000n),
        ],
        '2026-01',
      ),
    ).toEqual({ name: 'Hóa đơn', rest: ' tăng 29% so với cùng kỳ T12' });
  });

  it('goes by name between equal rises', () => {
    expect(
      categoryRise(
        [spending('Mua sắm', 100n, 200n), spending('Ăn uống', 50n, 150n)],
        '2026-11',
      ),
    ).toEqual({ name: 'Ăn uống', rest: ' tăng 200% so với cùng kỳ T10' });
  });

  it('is none for falls, new categories, and rises under 1%', () => {
    expect(
      categoryRise(
        [
          spending('Hóa đơn', 1_000n, 1_009n),
          spending('Mua sắm', 5n, 5n),
          spending('Học tập', 0n, 9_000n),
        ],
        '2026-11',
      ),
    ).toBeNull();
    expect(
      categoryRise([spending('Hóa đơn', 1_000n, 1_010n)], '2026-11')?.rest,
    ).toBe(' tăng 1% so với cùng kỳ T10');
  });
});

describe('the colors of the categories', () => {
  it('gives a category of its own a color that no name holds', () => {
    const pets = { ...FOOD, id: 'pets', name: 'Thú cưng' };
    // All seven names are there, so none is free.
    expect(categoryColors([...CATEGORIES, pets]).has('pets')).toBe(false);
    const without = CATEGORIES.filter((each) => each !== HEALTH);
    expect(categoryColors([...without, pets]).get('pets')).toBe('bg-chart-7');
    expect(categoryColors(CATEGORIES).has(OTHER.id)).toBe(false);
  });

  it('draws no "Khác" when every figure has a segment', () => {
    const colors = categoryColors(CATEGORIES);
    expect(
      categorySegments(
        [{ categoryId: FOOD.id, name: FOOD.name, amount: 1n }],
        colors,
      ).map((each) => each.name),
    ).toEqual(['Ăn uống']);
  });
});

describe('the stored layout', () => {
  it('reads nothing from what it did not write', () => {
    const empty = { hidden: [], dismissed: [] };
    for (const stored of ['not json', '3', 'null', '{"hidden":"jars"}']) {
      window.localStorage.setItem('k', stored);
      expect(readLayout('k')).toEqual(empty);
    }
    window.localStorage.setItem(
      'k',
      JSON.stringify({
        hidden: ['jars', 'hero'],
        dismissed: [1, ...Array.from({ length: 120 }, (_, n) => `s${n}`)],
      }),
    );
    const layout = readLayout('k');
    expect(layout.hidden).toEqual(['jars']);
    expect(layout.dismissed).toHaveLength(MAX_DISMISSED);
    expect(layout.dismissed.at(-1)).toBe('s119');
  });
});

describe('the colors of English default names', () => {
  const english: Record<string, string> = {
    'Ăn uống': 'Food and drink',
    'Hóa đơn': 'Bills',
    'Mua sắm': 'Shopping',
    'Giải trí': 'Entertainment',
    'Di chuyển': 'Transport',
    'Học tập': 'Education',
    'Sức khỏe': 'Health',
    Khác: 'Other',
    'Cà phê': 'Coffee',
    Lương: 'Salary',
  };

  it('are those of the Vietnamese names, in any order', () => {
    const renamed = CATEGORIES.map((each) => ({
      ...each,
      name: english[each.name]!,
    })).reverse();
    const colors = categoryColors(renamed);

    expect(colors).toEqual(categoryColors(CATEGORIES));
    expect(colors.has(OTHER.id)).toBe(false);
  });
});
