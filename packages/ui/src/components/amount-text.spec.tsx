import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AmountText, type AmountTextProps } from './amount-text.js';
import { RedesignScope } from './redesign-scope.js';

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
    ['expense', 105_000n, '\u2212105.000₫'],
    ['transfer', 3_200_000n, '3.200.000₫'],
    ['balance', 186_400_000n, '186.400.000₫'],
    ['balance', -420_000n, '\u2212420.000₫'],
    ['expense', 35_000n, '\u221235.000₫'],
    ['balance', 0n, '0₫'],
    ['expense', 999_999_999_999_999n, '\u2212999.999.999.999.999₫'],
  ] as const)('writes a %s of %o', (kind, amount, expected) => {
    expect(draw({ kind, amount }).text).toBe(expected);
  });

  it.each([
    ['income', 'text-success-fg'],
    ['transfer', 'text-ink-500'],
  ] as const)('colors a %s with %s', (kind, color) => {
    expect(draw({ kind, amount: 1000n }).classes).toContain(color);
  });

  it.each(['expense', 'balance'] as const)(
    'leaves the color of a %s to its surroundings',
    (kind) => {
      expect(draw({ kind, amount: 1000n }).root.className).not.toMatch(
        /text-(ink|success|danger)/,
      );
    },
  );

  it.each([
    [15, 'font-bold', 'text-legacy-body', 'text-small'],
    [18, 'font-bold', 'text-h3', 'text-small'],
    [20, 'font-bold', 'text-[20px]', 'text-body-sm'],
    [24, 'font-bold', 'text-legacy-h2', 'text-[17px]'],
    [30, 'font-bold', 'text-[30px]', 'text-[19px]'],
    [36, 'font-bold', 'text-[36px]', 'text-[22px]'],
    [40, 'font-bold', 'text-[40px]', 'text-legacy-h2'],
    [52, 'font-bold', 'text-[52px]', 'text-[31px]'],
    [56, 'font-bold', 'text-[56px]', 'text-[34px]'],
  ] as const)(
    'draws size %i in %s with a smaller currency sign',
    (size, weight, numberText, currencyText) => {
      const drawn = draw({ amount: 1000n, size, kind: 'income' });

      expect(drawn.classes).toEqual(
        expect.arrayContaining([weight, numberText, 'text-success-fg']),
      );
      expect(drawn.currencyClasses).toEqual(
        expect.arrayContaining([
          currencyText,
          'font-semibold',
          'tracking-normal',
        ]),
      );
    },
  );

  it.each([
    [undefined, 'text-ink-500'],
    ['muted-on-tint', 'text-ink-600'],
    ['income', 'text-success-fg'],
    ['hero', 'text-hero-currency'],
  ] as const)('tones the currency sign %s as %s', (currencyTone, color) => {
    expect(draw({ amount: 1000n, currencyTone }).currencyClasses).toContain(
      color,
    );
  });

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

describe('AmountText looks', () => {
  it('keeps the old classes outside the redesign', () => {
    const { root, currency } = draw({ amount: 18_500_000n, size: 30 });

    expect(root.className).toBe(
      'font-bold whitespace-nowrap tabular-nums text-[30px] tracking-[-0.03em]',
    );
    expect(currency.className).toBe(
      'font-semibold tracking-normal ml-1 text-[19px] text-ink-500',
    );
  });

  it.each([15, 18, 20, 24, 30, 36, 40, 52, 56] as const)(
    'draws a muted ₫ at 62%% of %s in the redesign',
    (size) => {
      const root = render(
        <RedesignScope>
          <AmountText amount={18_500_000n} size={size} currencyTone="income" />
        </RedesignScope>,
      ).container.firstElementChild!;

      expect(root.className.split(' ')).toContain('tabular-nums');
      expect(root.className).not.toContain('legacy');
      expect(root.querySelector('span')!.className.split(' ')).toEqual(
        expect.arrayContaining([
          'text-[length:max(11px,0.62em)]',
          'text-text-muted',
        ]),
      );
    },
  );

  it('colors income and a transfer with the redesign tokens', () => {
    render(
      <RedesignScope>
        <AmountText amount={1_000n} kind="income" data-testid="in" />
        <AmountText amount={1_000n} kind="transfer" data-testid="move" />
      </RedesignScope>,
    );

    expect(screen.getByTestId('in').className).toContain('text-success');
    expect(screen.getByTestId('move').className).toContain('text-text-muted');
  });
});
