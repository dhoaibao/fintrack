import { describe, expect, it } from 'vitest';
import { budgetLeft } from './budget-figures.js';
import { BUDGET } from './test-data.js';

describe('what the period has left (ADR-095)', () => {
  const income = BUDGET.plan!.income;
  const before = budgetLeft(BUDGET)!;

  it('takes what was set aside off what is left and the figure per day', () => {
    const after = budgetLeft({ ...BUDGET, setAside: 1_000_000n })!;

    expect(after.left).toBe(before.left - 1_000_000n);
    expect(after.perDay).toBeLessThan(before.perDay);
    expect(after.spent).toBe(before.spent);
  });

  it('stops at 0, and judges the pace by spending alone', () => {
    const after = budgetLeft({ ...BUDGET, setAside: income })!;

    expect(after.left).toBe(0n);
    expect(after.state).toBe(before.state);
  });
});
