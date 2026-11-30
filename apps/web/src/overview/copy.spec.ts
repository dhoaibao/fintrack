import { describe, expect, it } from 'vitest';
import {
  axisMonth,
  chartPoints,
  chartSummary,
  labelledIndexes,
  linePath,
} from './chart.js';
import {
  compactMoney,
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
    expect(state(1_000n, 851n).caption).toBe('sắp hết · ngày cuối kỳ');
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

describe('the shape of the assets chart', () => {
  it('stands the lowest and the highest where the artboard does', () => {
    expect(chartPoints([-5n, 0n, 5n]).map((each) => each.y)).toEqual([
      129.6,
      expect.closeTo(71.9, 5),
      expect.closeTo(14.2, 5),
    ]);
    const flat = chartPoints([7n, 7n]);
    expect(flat[0]!.y).toBe(flat[1]!.y);
    expect(linePath([])).toBe('');
  });

  it('labels every third month and the last', () => {
    expect(labelledIndexes(12)).toEqual([0, 3, 6, 9, 11]);
    // Th9 would run into "Nay" here, so it is left out.
    expect(labelledIndexes(11)).toEqual([0, 3, 6, 10]);
    expect(labelledIndexes(6)).toEqual([0, 3, 5]);
    expect(labelledIndexes(2)).toEqual([1]);
    expect(labelledIndexes(1)).toEqual([0]);
    expect(labelledIndexes(0)).toEqual([]);
    expect(axisMonth('2026-03')).toBe('Th3');
  });

  it('says in words what the line shows', () => {
    expect(chartSummary([100n, 50n])).toBe(
      'Tổng tài sản giảm 50% trong 2 tháng',
    );
    expect(chartSummary([0n, 50n])).toBe('Tổng tài sản tăng trong 2 tháng');
    expect(chartSummary([5n, 9n, 5n])).toBe(
      'Tổng tài sản không đổi trong 3 tháng',
    );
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
