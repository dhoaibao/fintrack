import { describe, expect, it } from 'vitest';
import { readAmount } from './fields.js';

describe('readAmount of the goal and debt forms', () => {
  it.each([
    ['2.5m', 2_500_000n],
    ['150,000', 150_000n],
    ['2 million', 2_000_000n],
    ['2tr5', 2_500_000n],
    ['1500k', 1_500_000n],
    ['1', 1n],
    ['999', 999n],
  ])('reads %s (ADR-092, ADR-094)', (text, amount) => {
    expect(readAmount(text)).toBe(amount);
  });

  it('reads 0 only where zero is allowed', () => {
    expect(readAmount('0', { zero: true })).toBe(0n);
    expect(readAmount('0')).toBeNull();
  });

  it.each(['2 m', '1.500k', '007', '1,5'])('does not read %s', (text) => {
    expect(readAmount(text)).toBeNull();
  });
});
