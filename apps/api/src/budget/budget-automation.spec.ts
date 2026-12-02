import { MAX_VND_AMOUNT } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import {
  leftoverOf,
  leftoverOffer,
  splitIncomeOf,
  type ClosedPeriod,
} from './budget-automation.js';

describe('leftoverOf', () => {
  it('is what income left over its spending, and never below 0', () => {
    expect(leftoverOf(20_000_000n, 17_500_000n)).toBe(2_500_000n);
    expect(leftoverOf(100n, 100n)).toBe(0n);
    expect(leftoverOf(100n, 130n)).toBe(0n);
  });

  it('holds sums past the cap of one entry', () => {
    expect(leftoverOf(MAX_VND_AMOUNT, 10n ** 20n)).toBe(0n);
    expect(leftoverOf(MAX_VND_AMOUNT, 1n)).toBe(MAX_VND_AMOUNT - 1n);
  });
});

describe('splitIncomeOf', () => {
  const salary = ['a', 'b'];

  it('adds up the salary categories and nothing else', () => {
    const sums = new Map([
      ['a', 20_000_000n],
      ['b', 5_000_000n],
      ['other', 99n],
    ]);
    expect(splitIncomeOf(sums, salary)).toBe(25_000_000n);
  });

  it('gives nothing without a salary or past the cap of one amount', () => {
    expect(splitIncomeOf(new Map(), salary)).toBeNull();
    expect(splitIncomeOf(new Map([['other', 5n]]), salary)).toBeNull();
    expect(splitIncomeOf(new Map([['a', 5n]]), [])).toBeNull();
    expect(
      splitIncomeOf(new Map([['a', MAX_VND_AMOUNT + 1n]]), salary),
    ).toBeNull();
    expect(splitIncomeOf(new Map([['a', MAX_VND_AMOUNT]]), salary)).toBe(
      MAX_VND_AMOUNT,
    );
  });
});

describe('leftoverOffer', () => {
  const closed: ClosedPeriod = {
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    leftover: 2_500_000n,
  };
  const on = { suggestLeftover: true, leftoverPeriodStart: null };

  it('offers the newest closed period while the switch is on', () => {
    expect(leftoverOffer(on, closed)).toEqual({
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      amount: 2_500_000n,
    });
  });

  it('offers nothing when off, without a period, or with nothing left', () => {
    expect(leftoverOffer({ ...on, suggestLeftover: false }, closed)).toBeNull();
    expect(leftoverOffer(on, null)).toBeNull();
    expect(leftoverOffer(on, { ...closed, leftover: 0n })).toBeNull();
  });

  it('offers nothing once that period was moved, and offers a newer one', () => {
    const moved = { ...on, leftoverPeriodStart: '2026-11-01' };
    expect(leftoverOffer(moved, closed)).toBeNull();
    expect(
      leftoverOffer(moved, { ...closed, periodStart: '2026-12-01' }),
    ).not.toBeNull();
  });
});
