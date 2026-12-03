import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AmountText, type AmountTextProps } from './amount-text.js';

function draw(props: AmountTextProps) {
  const root = render(<AmountText {...props} />).container.firstElementChild!;
  const currency = root.querySelector('span')!;
  return {
    root,
    currency,
    text: root.textContent,
    classes: root.className.split(' '),
    currencyClasses: currency.className.split(' '),
  };
}

describe('AmountText', () => {
  it.each([
    ['income', 32_000_000n, '+32.000.000₫'],
    ['expense', 105_000n, '−105.000₫'],
    ['transfer', 3_200_000n, '3.200.000₫'],
    ['balance', 186_400_000n, '186.400.000₫'],
    ['balance', -420_000n, '−420.000₫'],
    ['expense', 35_000n, '−35.000₫'],
    ['balance', 0n, '0₫'],
    ['expense', 999_999_999_999_999n, '−999.999.999.999.999₫'],
  ] as const)('writes a %s of %o', (kind, amount, expected) => {
    expect(draw({ kind, amount }).text).toBe(expected);
  });

  it.each([
    ['income', 'text-success'],
    ['transfer', 'text-text-muted'],
  ] as const)('colors a %s with %s', (kind, color) => {
    expect(draw({ kind, amount: 1000n }).classes).toContain(color);
  });

  it.each(['expense', 'balance'] as const)(
    'leaves the color of a %s to its surroundings',
    (kind) => {
      expect(draw({ kind, amount: 1000n }).root.className).not.toMatch(
        /text-(text|success|danger)/,
      );
    },
  );

  it.each([
    [15, 'text-[15px]', 'ml-[3px]'],
    [18, 'text-[18px]', 'ml-[3px]'],
    [20, 'text-[20px]', 'ml-[3px]'],
    [24, 'text-[24px]', 'ml-[3px]'],
    [30, 'text-[30px]', 'ml-1'],
    [36, 'text-[36px]', 'ml-1'],
    [40, 'text-[40px]', 'ml-[5px]'],
    [52, 'text-[52px]', 'ml-1.5'],
    [56, 'text-[56px]', 'ml-2'],
  ] as const)(
    'draws size %i as %s with a muted ₫ at 62%% of it',
    (size, numberText, gap) => {
      const drawn = draw({ amount: 1000n, size, kind: 'income' });

      expect(drawn.classes).toEqual(
        expect.arrayContaining(['font-bold', numberText, 'text-success']),
      );
      expect(drawn.currencyClasses).toEqual(
        expect.arrayContaining([
          gap,
          'text-[length:max(11px,0.62em)]',
          'text-text-muted',
          'font-semibold',
          'tracking-normal',
        ]),
      );
    },
  );

  it('marks money for tabular figures on one line', () => {
    const drawn = draw({ amount: 1000n });

    expect(drawn.root.hasAttribute('data-money')).toBe(true);
    expect(drawn.classes).toEqual(
      expect.arrayContaining(['tabular-nums', 'whitespace-nowrap']),
    );
  });

  it.each(['income', 'expense', 'transfer'] as const)(
    'refuses a negative %s',
    (kind) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => draw({ kind, amount: -1n })).toThrow(RangeError);

      vi.restoreAllMocks();
    },
  );
});
