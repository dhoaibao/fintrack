import type { BudgetBucketView, BudgetMethod } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import { hasSavingsJar, setAsideOf, withSetAside } from './budget-calc.js';

const bucket = (
  key: string,
  changes: Partial<BudgetBucketView> = {},
): BudgetBucketView => ({
  id: `id-${key}`,
  parentId: null,
  key,
  role: 'group',
  name: key,
  shareBps: 2000,
  limit: 2_000_000n,
  spent: 100_000n,
  expected: 0n,
  status: null,
  ...changes,
});

describe('what a period set aside (ADR-095)', () => {
  it.each<[bigint, bigint]>([
    [1_000_000n, 1_000_000n],
    [0n, 0n],
    [-500_000n, 0n],
  ])('takes a net of %s for %s', (net, expected) => {
    expect(setAsideOf(net)).toBe(expected);
  });

  it.each<[BudgetMethod, boolean]>([
    ['jars', true],
    ['fifty_thirty_twenty', true],
    ['envelopes', false],
    ['zero_based', false],
  ])('knows whether %s has a savings jar', (method, has) => {
    expect(hasSavingsJar(method)).toBe(has);
  });

  it('adds it to the savings jar beside its spending, and to no other', () => {
    const buckets = [
      bucket('savings'),
      bucket('freedom'),
      bucket('needs'),
      bucket('savings', { id: 'envelope', parentId: 'id-needs' }),
    ];

    expect(
      withSetAside(buckets, 'jars', 1_000_000n).map((each) => each.spent),
    ).toEqual([1_100_000n, 100_000n, 100_000n, 100_000n]);
  });

  it('adds nothing where the method has no savings jar', () => {
    const buckets = [bucket('savings')];

    expect(withSetAside(buckets, 'envelopes', 1_000_000n)).toEqual(buckets);
  });
});
