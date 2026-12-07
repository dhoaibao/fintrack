import { describe, expect, it } from 'vitest';
import {
  coverSchedule,
  debtPercent,
  monthlyInterest,
  nextDueOn,
  nextScheduleRow,
  paidForCycle,
  previousDueOn,
  simulateDebts,
  strategyOrder,
  type SimulatedDebt,
} from './debt.js';
import {
  debtScheduleInputSchema,
  MAX_SCHEDULE_ENTRIES,
} from './schemas/debt.js';

const TODAY = '2026-11-30';
const MAX_TOTAL = 10n ** 30n - 1n;

function debt(
  id: string,
  owed: bigint,
  aprBps = 0,
  minimum: bigint | null = null,
  kind: SimulatedDebt['kind'] = 'installment',
): SimulatedDebt {
  return { id, kind, owed, aprBps, minimum };
}

function simulate(
  debts: SimulatedDebt[],
  extra = 0n,
  strategy: 'avalanche' | 'snowball' = 'avalanche',
) {
  return simulateDebts({ debts, strategy, extra, today: TODAY });
}

describe('the S06 sample (phase AC-3)', () => {
  const sample = [
    debt('vib', 6_420_000n, 2_800, 640_000n, 'credit_card'),
    debt('vehicle', 17_800_000n, 1_200, 1_650_000n),
    debt('study', 4_000_000n, 0, 1_000_000n),
    debt('friend', 2_000_000n, 0, null, 'personal'),
  ];

  it('makes Avalanche cheaper than Snowball and debt-free no later', () => {
    const avalanche = simulate(sample, 500_000n, 'avalanche');
    const snowball = simulate(sample, 500_000n, 'snowball');

    expect(avalanche.order).toEqual(['vib', 'vehicle', 'study', 'friend']);
    expect(snowball.order).toEqual(['friend', 'study', 'vib', 'vehicle']);
    expect(avalanche.totalInterest).toBe(1_456_251n);
    expect(snowball.totalInterest).toBe(1_687_275n);
    expect(avalanche.totalInterest! < snowball.totalInterest!).toBe(true);
    expect(avalanche.months).toBe(9);
    expect(snowball.months).toBe(9);
    expect(avalanche.debtFreeMonth).toBe('2027-08');
    expect(avalanche.debtFreeMonth! <= snowball.debtFreeMonth!).toBe(true);
    expect(avalanche.projection).toHaveLength(10);
    expect(avalanche.projection[0]).toEqual({
      month: '2026-11',
      owed: 30_220_000n,
    });
    expect(avalanche.projection.at(-1)).toEqual({
      month: '2027-08',
      owed: 0n,
    });
  });

  it.each([
    ['avalanche', 1_737_768n],
    ['snowball', 1_924_030n],
  ] as const)('takes longer with %s and no extra', (strategy, interest) => {
    const plan = simulate(sample, 0n, strategy);

    expect(plan.months).toBe(10);
    expect(plan.totalInterest).toBe(interest);
  });

  it('leaves the debts it is given as they were', () => {
    const before = structuredClone(sample);
    simulate(sample, 500_000n, 'snowball');

    expect(sample).toEqual(before);
  });
});

describe('monthly interest', () => {
  it.each([
    [6_420_000n, 2_800, 149_800n],
    [59_999n, 1, 0n],
    [60_000n, 1, 1n],
    [179_999n, 1, 1n],
    [180_000n, 1, 2n],
    [1_000_000n, 0, 0n],
  ])('of %s at %i basis points is %s', (balance, aprBps, interest) => {
    expect(monthlyInterest(balance, aprBps)).toBe(interest);
  });
});

describe('the order of the strategies', () => {
  const debts = [
    debt('a', 300n, 1_000),
    debt('paid', 0n, 9_000),
    debt('b', 100n, 2_000),
    debt('c', 300n, 2_000),
    debt('overpaid', -50n, 9_000),
    debt('d', 100n, 1_000),
  ];

  it.each([
    ['avalanche', ['b', 'c', 'a', 'd']],
    ['snowball', ['b', 'd', 'a', 'c']],
  ] as const)('keeps the order of creation on %s ties', (strategy, ids) => {
    expect(strategyOrder(debts, strategy).map(({ id }) => id)).toEqual(ids);
    expect(debts[0]!.id).toBe('a');
  });
});

describe('the simulation', () => {
  it('charges no interest to a card paid in full in a month', () => {
    const plan = simulate(
      [debt('card', 1_000_000n, 2_400, null, 'credit_card')],
      1_000_000n,
    );

    expect(plan.months).toBe(1);
    expect(plan.totalInterest).toBe(0n);
  });

  it('charges a card whose payment is one đồng short', () => {
    const plan = simulate(
      [debt('card', 1_000_000n, 2_400, null, 'credit_card')],
      999_999n,
    );

    // 20.001 đồng are left, and the next month covers them.
    expect(plan.projection[1]!.owed).toBe(20_001n);
    expect(plan.months).toBe(2);
    expect(plan.totalInterest).toBe(20_000n);
  });

  it('lets a card minimum that covers the balance avoid interest', () => {
    const plan = simulate([
      debt('card', 500_000n, 2_400, 640_000n, 'credit_card'),
    ]);

    expect(plan.months).toBe(1);
    expect(plan.totalInterest).toBe(0n);
  });

  it('charges a loan its interest even when the balance is covered', () => {
    const plan = simulate([debt('loan', 1_000_000n, 2_400)], 1_000_000n);

    expect(plan.months).toBe(2);
    // 20.000 on the first month, then 400 on what is left of it.
    expect(plan.totalInterest).toBe(20_400n);
  });

  it('rolls the minimum of a paid debt on to the next', () => {
    const plan = simulate(
      [debt('a', 100n, 0, 100n), debt('b', 300n, 0, 50n)],
      0n,
      'snowball',
    );

    expect(plan.projection.map(({ owed }) => owed)).toEqual([
      400n,
      250n,
      100n,
      0n,
    ]);
    expect(plan.debtFreeMonth).toBe('2027-02');
  });

  it('passes on what a minimum does not need in the same month', () => {
    const plan = simulate(
      [debt('a', 40n, 0, 100n), debt('b', 160n, 0, 50n)],
      0n,
      'snowball',
    );

    expect(plan.projection.map(({ owed }) => owed)).toEqual([200n, 50n, 0n]);
  });

  it('is debt-free now when nothing is owed', () => {
    expect(simulate([debt('paid', 0n, 100, 500n)], 100n)).toEqual({
      months: 0,
      debtFreeMonth: '2026-11',
      totalInterest: 0n,
      order: [],
      projection: [{ month: '2026-11', owed: 0n }],
    });
  });

  it('does not spend the minimum of a debt that owes nothing', () => {
    const plan = simulate([debt('paid', 0n, 0, 500n), debt('a', 100n, 0, 50n)]);

    expect(plan.months).toBe(2);
  });

  it('ends in the 600th month', () => {
    const plan = simulate([debt('a', 600n, 0, 1n)]);

    expect(plan.months).toBe(600);
    expect(plan.debtFreeMonth).toBe('2076-11');
    expect(plan.projection).toHaveLength(601);
  });

  it.each([
    ['one đồng is left after 600 months', debt('a', 601n, 0, 1n)],
    ['nothing is paid', debt('a', 1_000_000n, 10_000)],
  ])('never ends when %s', (_case, owing) => {
    const plan = simulate([owing]);

    expect(plan).toMatchObject({
      months: null,
      debtFreeMonth: null,
      totalInterest: null,
      order: ['a'],
    });
    expect(plan.projection).toHaveLength(601);
  });

  it.each([
    ['what is owed', debt('a', 999_999_999_999_999n, 10_000)],
    [
      'the total interest',
      debt('a', 10n ** 29n, 10_000, monthlyInterest(10n ** 29n, 10_000)),
    ],
  ])('stops once %s passes 30 digits', (_case, owing) => {
    const plan = simulate([owing]);

    expect(plan).toMatchObject({
      months: null,
      debtFreeMonth: null,
      totalInterest: null,
    });
    expect(plan.projection.length).toBeLessThan(601);
    expect(plan.projection.every(({ owed }) => owed <= MAX_TOTAL)).toBe(true);
  });

  it('has no total interest above 30 digits for a plan that would end', () => {
    const owed = 10n ** 29n;
    // Just above the first interest: paid off after about 170 months.
    const minimum = monthlyInterest(owed, 10_000) + 10n ** 22n;
    const plan = simulate([debt('a', owed, 10_000, minimum)]);

    expect(plan).toMatchObject({
      months: null,
      debtFreeMonth: null,
      totalInterest: null,
    });
    // It goes on while the total interest still fits: past 120 months.
    expect(plan.projection.length).toBeGreaterThan(120);
    expect(plan.projection.at(-1)!.owed).toBeGreaterThan(0n);
    expect(plan.projection.at(-1)!.owed).toBeLessThan(owed);
  });
});

describe('due dates', () => {
  it.each([
    ['today', 30, '2026-11-30', '2026-11-30', '2026-10-30'],
    ['later this month', 25, '2026-11-20', '2026-11-25', '2026-10-25'],
    ['next month once passed', 5, '2026-11-20', '2026-12-05', '2026-11-05'],
    ['across the year', 5, '2026-12-20', '2027-01-05', '2026-12-05'],
    ['back across the year', 15, '2027-01-10', '2027-01-15', '2026-12-15'],
    ['at the end of November', 31, '2026-11-20', '2026-11-30', '2026-10-31'],
    ['at the end of February', 30, '2027-02-01', '2027-02-28', '2027-01-30'],
    ['on a leap day', 31, '2028-02-29', '2028-02-29', '2028-01-31'],
    ['after a short month', 31, '2027-03-01', '2027-03-31', '2027-02-28'],
  ])('falls %s', (_case, dueDay, today, next, previous) => {
    expect(nextDueOn(dueDay, today)).toBe(next);
    expect(previousDueOn(dueDay, today)).toBe(previous);
  });

  it.each([
    ['never paid', null, false],
    ['paid before the previous due date', '2026-11-04', false],
    ['paid on the previous due date', '2026-11-05', false],
    ['paid the day after it', '2026-11-06', true],
    ['paid today', '2026-11-20', true],
  ])('knows a cycle %s', (_case, lastPaidOn, paid) => {
    expect(paidForCycle(lastPaidOn, 5, '2026-11-20')).toBe(paid);
  });
});

describe('the payment schedule (ADR-074)', () => {
  const rows = [
    { dueOn: '2027-02-10', amount: 100_000n },
    { dueOn: '2027-01-10', amount: 941_700n },
    { dueOn: '2027-03-10', amount: 116_919n },
  ];
  const lefts = (progress: bigint) =>
    coverSchedule(rows, progress).map((row) => row.left);

  it('sorts the rows by date and leaves them whole before any payment', () => {
    expect(coverSchedule(rows, 0n)).toEqual([
      { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
      { dueOn: '2027-02-10', amount: 100_000n, left: 100_000n },
      { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
    ]);
  });

  it('covers the rows from the oldest', () => {
    expect(lefts(500_000n)).toEqual([441_700n, 100_000n, 116_919n]);
    expect(lefts(941_700n)).toEqual([0n, 100_000n, 116_919n]);
    expect(lefts(1_000_000n)).toEqual([0n, 41_700n, 116_919n]);
    expect(lefts(1_158_619n)).toEqual([0n, 0n, 0n]);
    expect(lefts(5_000_000n)).toEqual([0n, 0n, 0n]);
  });

  it('counts a negative progress as none, and puts a deleted payment back', () => {
    expect(lefts(-50n)).toEqual(lefts(0n));
    expect(lefts(500_000n)[0]).toBe(441_700n);
    expect(lefts(0n)[0]).toBe(941_700n);
  });

  it('takes the first row that has something left as the next', () => {
    expect(nextScheduleRow(coverSchedule(rows, 0n))?.dueOn).toBe('2027-01-10');
    expect(nextScheduleRow(coverSchedule(rows, 941_700n))?.dueOn).toBe(
      '2027-02-10',
    );
    expect(nextScheduleRow(coverSchedule(rows, 1_158_619n))).toBeNull();
    expect(nextScheduleRow([])).toBeNull();
  });
});

describe('the schedule write (ADR-074)', () => {
  const entry = (dueOn: string, amount = '100000') => ({ dueOn, amount });

  it('takes an empty list, which clears the schedule', () => {
    expect(debtScheduleInputSchema.safeParse({ entries: [] }).success).toBe(
      true,
    );
  });

  it('takes up to 24 rows with their own dates', () => {
    const day = (n: number) =>
      `2027-${String(1 + (n % 12)).padStart(2, '0')}-${n < 12 ? '10' : '11'}`;
    const entries = (count: number) =>
      Array.from({ length: count }, (_, n) => entry(day(n)));
    expect(
      debtScheduleInputSchema.safeParse({
        entries: entries(MAX_SCHEDULE_ENTRIES),
      }).success,
    ).toBe(true);
    expect(
      debtScheduleInputSchema.safeParse({
        entries: [...entries(MAX_SCHEDULE_ENTRIES), entry('2028-01-10')],
      }).success,
    ).toBe(false);
  });

  it.each([
    ['a repeated date', [entry('2027-01-10'), entry('2027-01-10')]],
    ['an amount of 0', [entry('2027-01-10', '0')]],
    ['an amount past the cap', [entry('2027-01-10', '1000000000000000')]],
    ['a date that is not one', [entry('2027-02-30')]],
  ])('refuses %s', (_case, entries) => {
    expect(debtScheduleInputSchema.safeParse({ entries }).success).toBe(false);
  });

  it('refuses a field it does not know', () => {
    expect(
      debtScheduleInputSchema.safeParse({ entries: [], extra: 1 }).success,
    ).toBe(false);
  });
});

describe('the bar of a debt', () => {
  it.each([
    ['credit_card', 6_420_000n, 20_000_000n, 32],
    ['credit_card', 0n, 20_000_000n, 0],
    ['credit_card', 25_000_000n, 20_000_000n, 100],
    ['credit_card', 1n, 0n, 0],
    ['installment', 17_800_000n, 30_000_000n, 40],
    ['installment', 30_000_000n, 30_000_000n, 0],
    ['installment', 35_000_000n, 30_000_000n, 0],
    ['personal', 0n, 2_000_000n, 100],
    ['personal', -5n, 2_000_000n, 100],
    ['credit_card', -5n, 2_000_000n, 0],
  ] as const)('of a %s owing %s of %s is %i', (kind, owed, whole, percent) => {
    expect(debtPercent(kind, owed, whole)).toBe(percent);
  });
});
