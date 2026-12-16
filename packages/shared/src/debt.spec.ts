import { describe, expect, it } from 'vitest';
import {
  coverSchedule,
  billDueDay,
  debtPercent,
  installmentDates,
  isWalletDebt,
  mergeSchedule,
  splitEvenly,
  monthlyInterest,
  nextDueOn,
  nextScheduleRow,
  paidForCycle,
  previousDueOn,
  simulatedDebtOf,
  simulateDebts,
  strategyOrder,
  type SimulatedDebt,
} from './debt.js';
import {
  createDebtInputSchema,
  debtPurchaseInputSchema,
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

  it.each([
    ['without what was left', {}, true],
    ['with nothing left', { seenLeft: '0' }, true],
    ['with what was left', { seenLeft: '1158619' }, true],
    ['with a negative left', { seenLeft: '-1' }, false],
    ['with nothing owed', { seenOwed: '0' }, true],
    ['with what was owed', { seenOwed: '1158619' }, true],
    ['with a negative owed', { seenOwed: '-1' }, false],
  ])('judges a write %s', (_case, seen, valid) => {
    expect(
      debtScheduleInputSchema.safeParse({ entries: [], ...seen }).success,
    ).toBe(valid);
  });
});

describe('the simulation with a payment schedule (ADR-075)', () => {
  const NOW = '2026-12-07';
  const rows = [
    { dueOn: '2027-01-10', left: 941_700n },
    { dueOn: '2027-02-10', left: 100_000n },
    { dueOn: '2027-03-10', left: 116_919n },
  ];
  const scheduled = (
    changes: Partial<SimulatedDebt> = {},
    id = 'spay',
  ): SimulatedDebt => ({
    id,
    kind: 'credit_card',
    owed: 1_158_619n,
    aprBps: 0,
    minimum: 941_700n,
    schedule: rows,
    ...changes,
  });
  const run = (
    debts: SimulatedDebt[],
    extra = 0n,
    strategy: 'avalanche' | 'snowball' = 'avalanche',
  ) => simulateDebts({ debts, strategy, extra, today: NOW });
  const owedOf = (result: ReturnType<typeof run>) =>
    result.projection.map((point) => point.owed);

  it('pays the rows of each month, so the case of SPayLater ends in March (AC-2)', () => {
    const result = run([scheduled()]);

    expect(result).toMatchObject({
      months: 3,
      debtFreeMonth: '2027-03',
      totalInterest: 0n,
    });
    expect(result.projection).toEqual([
      { month: '2026-12', owed: 1_158_619n },
      { month: '2027-01', owed: 216_919n },
      { month: '2027-02', owed: 116_919n },
      { month: '2027-03', owed: 0n },
    ]);
  });

  it('does not change a debt that has no rows, or whose rows are covered (AC-1)', () => {
    const plain = { ...scheduled(), schedule: undefined };
    expect(run([plain])).toEqual(run([scheduled({ schedule: [] })]));
    expect(run([plain])).toEqual(
      run([scheduled({ schedule: [{ dueOn: '2027-01-10', left: 0n }] })]),
    );
    // Paid by its minimum of 941.700: two payments.
    expect(run([plain]).months).toBe(2);
  });

  it('pays a row that is overdue, or of this month, in the first month (AC-3)', () => {
    const late = scheduled({
      owed: 500_000n,
      schedule: [
        { dueOn: '2026-11-10', left: 200_000n },
        { dueOn: '2026-12-20', left: 100_000n },
        { dueOn: '2027-02-10', left: 200_000n },
      ],
    });
    const result = run([late]);

    // 200.000 overdue and 100.000 of this month in January, 200.000 in February.
    expect(owedOf(result)).toEqual([500_000n, 200_000n, 0n]);
    expect(result.debtFreeMonth).toBe('2027-02');
  });

  it('charges interest in a month without a row (AC-3)', () => {
    const bearing = scheduled({
      aprBps: 12_000,
      kind: 'installment',
      owed: 1_000_000n,
      schedule: [{ dueOn: '2027-02-10', left: 1_000_000n }],
    });
    const result = run([bearing]);

    // January pays nothing, and 10% a month grows the balance by 100.000.
    expect(owedOf(result).slice(0, 3)).toEqual([
      1_000_000n,
      1_100_000n,
      1_100_000n + 110_000n - 1_000_000n,
    ]);
  });

  it('pays no more than is owed when the rows add up to more', () => {
    // 1.158.619 of rows on a debt that owes 500.000.
    const over = scheduled({ owed: 500_000n });
    const result = run([over, scheduled({}, 'other')]);

    expect(owedOf(run([over]))).toEqual([500_000n, 0n]);
    expect(run([over])).toMatchObject({
      months: 1,
      debtFreeMonth: '2027-01',
      totalInterest: 0n,
    });
    // What it would have paid above what it owed goes to no other debt.
    expect(owedOf(result)).toEqual([1_658_619n, 216_919n, 116_919n, 0n]);
  });

  it('uses the minimum from the month after the last row (AC-3)', () => {
    const short = scheduled({ owed: 1_500_000n, minimum: 200_000n });
    const result = run([short]);

    expect(owedOf(result)).toEqual([
      1_500_000n,
      558_300n,
      458_300n,
      341_381n,
      141_381n,
      0n,
    ]);
    expect(result.debtFreeMonth).toBe('2027-05');
  });

  it('gives a scheduled debt no extra while it has rows (AC-4)', () => {
    const card = debt('vib', 6_420_000n, 2800, 640_000n, 'credit_card');
    for (const strategy of ['avalanche', 'snowball'] as const) {
      const result = run([card, scheduled()], 500_000n, strategy);

      expect(result).toMatchObject({
        months: 7,
        debtFreeMonth: '2027-07',
        totalInterest: 541_257n,
      });
      expect(owedOf(result)).toEqual([
        7_578_619n,
        5_646_719n,
        4_533_414n,
        3_379_547n,
        2_318_403n,
        1_232_499n,
        121_257n,
        0n,
      ]);
    }
    expect(run([card, scheduled()], 0n).months).toBe(12);
  });

  it('leaves the rows of the debts it is given as they were', () => {
    const given = [scheduled()];
    const copy = structuredClone(given);
    run(given, 500_000n);

    expect(given).toEqual(copy);
  });

  it('gives the same figures from the figures of a debt as the API holds them (AC-6)', () => {
    const figures = {
      id: 'spay',
      kind: 'credit_card' as const,
      owed: 1_158_619n,
      aprBps: 0,
      minPayment: 941_700n,
      schedule: [
        { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
        { dueOn: '2027-02-10', amount: 100_000n, left: 0n },
        { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
      ],
    };

    expect(simulatedDebtOf(figures)).toEqual({
      id: 'spay',
      kind: 'credit_card',
      owed: 1_158_619n,
      aprBps: 0,
      minimum: 941_700n,
      schedule: [
        { dueOn: '2027-01-10', left: 941_700n },
        { dueOn: '2027-03-10', left: 116_919n },
      ],
    });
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

describe('the Trả sau kind (ADR-076)', () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const base = {
    kind: 'pay_later',
    name: 'Shopee SPayLater',
    icon: 'card',
    aprBps: 0,
    owed: '1158619',
  };

  it('keeps its debt on a wallet, as a card does', () => {
    expect(isWalletDebt('pay_later')).toBe(true);
    expect(isWalletDebt('credit_card')).toBe(true);
    expect(isWalletDebt('installment')).toBe(false);
    expect(isWalletDebt('personal')).toBe(false);
    // The used part of a limit, as for a card.
    expect(debtPercent('pay_later', 2_500_000n, 10_000_000n)).toBe(25);
  });

  it('charges no interest in a month that clears it, as a card', () => {
    const later = debt('later', 1_000_000n, 2400, 1_000_000n, 'pay_later');
    const loan = debt('loan', 1_000_000n, 2400, 1_000_000n, 'installment');

    expect(simulate([later])).toMatchObject({ months: 1, totalInterest: 0n });
    // The loan pays 20.000 of interest, then 400 on the 20.000 left.
    expect(simulate([loan]).totalInterest).toBe(20_400n);
  });

  it('takes a free wallet or a new one by name, with no minimum or due day', () => {
    for (const body of [
      { ...base, newWallet: { name: 'SPayLater' } },
      { ...base, walletId: owner },
      { ...base, walletId: owner, minPayment: '941700', dueDay: 10 },
    ]) {
      expect(createDebtInputSchema.safeParse(body).success).toBe(true);
    }
  });

  it('refuses the fields it does not have, a minimum of 0, and a wallet choice that is not one', () => {
    for (const body of [
      { ...base, walletId: owner, statementDay: 15 },
      { ...base, walletId: owner, lender: 'Shopee' },
      { ...base, walletId: owner, principal: '1000000' },
      {
        ...base,
        newWallet: { name: 'SPayLater', creditLimit: '20000000' },
      },
      { ...base, walletId: owner, minPayment: '0' },
      { ...base, walletId: owner, newWallet: { name: 'SPayLater' } },
      { ...base },
    ]) {
      expect(createDebtInputSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('a Trả sau purchase (ADR-077)', () => {
  it('finds the first bill from the completion date, as Shopee says', () => {
    expect(installmentDates('2026-05-22', 24, 1)).toEqual(['2026-06-10']);
    expect(installmentDates('2026-05-24', 24, 1)).toEqual(['2026-07-10']);
    expect(installmentDates('2026-05-13', 14, 1)).toEqual(['2026-06-01']);
    expect(installmentDates('2026-05-14', 14, 1)).toEqual(['2026-07-01']);
    // A month apart, across the year.
    expect(installmentDates('2026-12-20', 24, 3)).toEqual([
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
    ]);
    expect(installmentDates('2026-12-30', 24, 2)).toEqual([
      '2027-02-10',
      '2027-03-10',
    ]);
    expect(billDueDay(24)).toBe(10);
    expect(billDueDay(14)).toBe(1);
  });

  it('splits a price evenly, the rest on the first part', () => {
    expect(splitEvenly(300_000n, 3)).toEqual([100_000n, 100_000n, 100_000n]);
    expect(splitEvenly(100_000n, 3)).toEqual([33_334n, 33_333n, 33_333n]);
    expect(splitEvenly(5n, 1)).toEqual([5n]);
  });

  it('keeps rows at what is left, drops covered ones, and sums by date', () => {
    const merged = mergeSchedule(
      [
        { dueOn: '2026-12-10', left: 0n },
        { dueOn: '2027-01-10', left: 441_700n },
        { dueOn: '2027-02-10', left: 100_000n },
      ],
      [
        { dueOn: '2027-02-10', amount: 108_850n },
        { dueOn: '2026-12-31', amount: 200_000n },
      ],
    );

    expect(merged).toEqual([
      { dueOn: '2026-12-31', amount: 200_000n },
      { dueOn: '2027-01-10', amount: 441_700n },
      { dueOn: '2027-02-10', amount: 208_850n },
    ]);
    // What is left grows by exactly the purchase.
    const sum = (amounts: bigint[]) => amounts.reduce((a, b) => a + b, 0n);
    expect(sum(merged.map((row) => row.amount))).toBe(
      441_700n + 100_000n + 108_850n + 200_000n,
    );
  });

  it('takes a purchase whose installments cover the price, in allowed counts', () => {
    const base = {
      title: 'Tai nghe',
      categoryId: '11111111-1111-4111-8111-111111111111',
      price: '300000',
      completedOn: '2026-12-20',
    };
    const three = [
      { dueOn: '2027-01-10', amount: '108850' },
      { dueOn: '2027-02-10', amount: '108850' },
      { dueOn: '2027-03-10', amount: '108850' },
    ];
    expect(
      debtPurchaseInputSchema.safeParse({ ...base, installments: three })
        .success,
    ).toBe(true);
    for (const installments of [
      three.map((each) => ({ ...each, amount: '90000' })),
      [three[0], { ...three[1], dueOn: '2027-01-10' }, three[2]],
      three.slice(0, 2).concat(three, three.slice(0, 0)).slice(0, 4),
      [],
    ]) {
      expect(
        debtPurchaseInputSchema.safeParse({ ...base, installments }).success,
      ).toBe(false);
    }
    expect(
      debtPurchaseInputSchema.safeParse({
        ...base,
        title: 'x'.repeat(81),
        installments: three,
      }).success,
    ).toBe(false);
  });

  it('gives a Trả sau a bill day of the 14th or the 24th only', () => {
    const later = {
      kind: 'pay_later',
      name: 'SPayLater',
      icon: 'card',
      aprBps: 0,
      owed: '0',
      newWallet: { name: 'SPayLater' },
    };
    for (const statementDay of [14, 24]) {
      expect(
        createDebtInputSchema.safeParse({ ...later, statementDay }).success,
      ).toBe(true);
    }
    expect(
      createDebtInputSchema.safeParse({ ...later, statementDay: 15 }).success,
    ).toBe(false);
  });
});
