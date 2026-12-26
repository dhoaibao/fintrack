import { describe, expect, it } from 'vitest';
import { budgetMonthSchema, vndTotalSchema } from './schemas/budget.js';
import {
  allocate,
  bucketStatus,
  budgetPeriod,
  expectedSpend,
  paceOf,
  shareOf,
} from './budget.js';

describe('budgetPeriod', () => {
  it.each<[string, string, string]>([
    ['2026-03', '2026-03-01', '2026-03-31'],
    ['2026-02', '2026-02-01', '2026-02-28'],
    ['2028-02', '2028-02-01', '2028-02-29'],
    ['2026-12', '2026-12-01', '2026-12-31'],
  ])('%s runs %s to %s', (month, start, end) => {
    expect(budgetPeriod(month)).toEqual({ start, end });
  });
});

describe('budgetMonthSchema', () => {
  it.each(['2026-00', '2026-13', '2026-1', '0000-01', '2026-01-01', ''])(
    'refuses %s',
    (month) => {
      expect(budgetMonthSchema.safeParse(month).success).toBe(false);
    },
  );
});

describe('paceOf', () => {
  const period = budgetPeriod('2027-02');

  it.each<[string, number, number]>([
    ['2027-02-01', 1, 28],
    ['2027-02-14', 14, 28],
    ['2027-02-28', 28, 28],
  ])('on %s counts %i of %i days', (today, elapsedDays, totalDays) => {
    expect(paceOf(period, today)).toEqual({ elapsedDays, totalDays });
  });

  it('counts today when the date is outside the month', () => {
    expect(paceOf(period, '2028-01-01')).toEqual({
      elapsedDays: 28,
      totalDays: 28,
    });
    expect(paceOf(period, '2020-01-01')).toEqual({
      elapsedDays: 1,
      totalDays: 28,
    });
  });
});

describe('the pace of a limit', () => {
  const plan = 2_800_000n;
  const period = budgetPeriod('2027-02');

  it.each<[string, bigint]>([
    ['2027-02-01', 100_000n],
    ['2027-02-14', 1_400_000n],
    ['2027-02-28', 2_800_000n],
  ])('on %s allows %i đồng', (today, expected) => {
    expect(expectedSpend(plan, paceOf(period, today))).toBe(expected);
  });

  it.each<[string, bigint, 'over_plan' | 'ahead_of_pace' | 'on_pace']>([
    ['2027-02-14', 0n, 'on_pace'],
    ['2027-02-14', 1_400_000n, 'on_pace'],
    ['2027-02-14', 1_400_001n, 'ahead_of_pace'],
    ['2027-02-14', 2_800_001n, 'over_plan'],
    // Whole đồng, so one đồng over the pace is already ahead of it.
    ['2027-02-01', 100_001n, 'ahead_of_pace'],
  ])('with %i đồng spent on %s is %s', (today, spent, status) => {
    expect(bucketStatus(spent, plan, paceOf(period, today))).toBe(status);
  });
});

describe('allocate', () => {
  it('splits the six jars of a salary', () => {
    expect(allocate(32_000_000n, [5500, 1000, 1000, 1000, 1000, 500])).toEqual([
      17_600_000n,
      3_200_000n,
      3_200_000n,
      3_200_000n,
      3_200_000n,
      1_600_000n,
    ]);
  });

  it('gives the leftover đồng away in weight order, never losing one', () => {
    const parts = allocate(100n, [3333, 3333, 3334]);

    expect(parts.reduce((sum, part) => sum + part, 0n)).toBe(100n);
    expect(parts).toEqual([33n, 33n, 34n]);
  });

  it('keeps the same answer for the same input', () => {
    const weights = [5000, 3000, 2000];

    expect(allocate(999n, weights)).toEqual(allocate(999n, weights));
    expect(allocate(999n, weights).reduce((sum, part) => sum + part, 0n)).toBe(
      999n,
    );
  });

  it.each<[string, bigint, number[]]>([
    ['negative income', -1n, [10_000]],
    ['no weight', 100n, [0]],
    ['a fractional weight', 100n, [1.5]],
    ['a negative weight', 100n, [-1, 10_001]],
  ])('refuses %s', (_case, income, weights) => {
    expect(() => allocate(income, weights)).toThrow(RangeError);
  });
});

describe('shareOf', () => {
  it('rounds down to whole đồng', () => {
    expect(shareOf(33_333n, 5000)).toBe(16_666n);
    expect(shareOf(32_000_000n, 5500)).toBe(17_600_000n);
  });
});

describe('a spending total', () => {
  it('carries more than one entry may hold', () => {
    const total = 10n ** 25n;

    expect(vndTotalSchema.encode(total)).toBe(total.toString());
    expect(vndTotalSchema.parse(total.toString())).toBe(total);
  });

  it('refuses a negative or fractional total', () => {
    expect(vndTotalSchema.safeParse('-1').success).toBe(false);
    expect(vndTotalSchema.safeParse('1.5').success).toBe(false);
    expect(vndTotalSchema.safeParse('').success).toBe(false);
  });
});
