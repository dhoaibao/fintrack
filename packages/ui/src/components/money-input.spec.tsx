import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MoneyInput, type MoneyInputProps } from './money-input.js';

const UNREADABLE = 'Không đọc được số tiền. Thử “35k”.';

type HarnessProps = Partial<Omit<MoneyInputProps, 'value'>> & {
  initial?: bigint | null;
};

/** A parent that stores the value, with buttons that replace it. */
function Harness({ initial = null, onValueChange, ...props }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <MoneyInput
        label="Số tiền"
        {...props}
        value={value}
        onValueChange={(next, detail) => {
          setValue(next);
          onValueChange?.(next, detail);
        }}
      />
      <output>{value === null ? 'null' : value.toString()}</output>
      <button type="button" onClick={() => setValue(null)}>
        clear
      </button>
      <button type="button" onClick={() => setValue(72_000n)}>
        replace
      </button>
      <button type="button" onClick={() => setValue(35_000n)}>
        restore
      </button>
    </>
  );
}

function setup(props: HarnessProps = {}) {
  const onValueChange = vi.fn();
  const view = render(<Harness {...props} onValueChange={onValueChange} />);
  const field = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'Số tiền',
  });
  return {
    ...view,
    user: userEvent.setup(),
    onValueChange,
    field,
    value: () => view.container.querySelector('output')!.textContent,
    button: (name: string) =>
      screen.getByRole<HTMLButtonElement>('button', { name }),
  };
}

describe('MoneyInput', () => {
  it('shows a hint under the amount until an error replaces it', () => {
    const { rerender } = render(
      <MoneyInput
        label="Chuyển"
        value={null}
        onValueChange={() => {}}
        hint="Tối đa 100.000 ₫"
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Chuyển' });
    const described = () =>
      document.getElementById(input.getAttribute('aria-describedby')!)!
        .textContent;

    expect(described()).toBe('Tối đa 100.000 ₫');

    rerender(
      <MoneyInput
        label="Chuyển"
        value={null}
        onValueChange={() => {}}
        hint="Tối đa 100.000 ₫"
        error="Nhập số tiền."
      />,
    );
    expect(described()).toBe('Nhập số tiền.');
    expect(screen.queryByText('Tối đa 100.000 ₫')).toBeNull();
  });

  it('starts empty with a text keyboard and no error', () => {
    const { field } = setup();

    expect(field.value).toBe('');
    expect(field.placeholder).toBe('0');
    expect(field.getAttribute('inputmode')).toBe('text');
    expect(field.getAttribute('autocomplete')).toBe('off');
    expect(field.getAttribute('spellcheck')).toBe('false');
    expect(field.getAttribute('enterkeyhint')).toBe('done');
    expect(field.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the starting value in dot groups', () => {
    expect(setup({ initial: 420_000n }).field.value).toBe('420.000');
  });

  it.each([
    ['35k', '35000', '35.000'],
    ['2tr5', '2500000', '2.500.000'],
    ['1,5tr', '1500000', '1.500.000'],
    ['150.000', '150000', '150.000'],
    ['35.000', '35000', '35.000'],
  ])('reads "%s" and formats it on blur', async (typed, amount, shown) => {
    const { user, field, value, onValueChange } = setup();

    await user.type(field, typed);

    expect(value()).toBe(amount);
    expect(field.value).toBe(typed);
    expect(onValueChange).toHaveBeenLastCalledWith(BigInt(amount), {
      status: 'valid',
      text: typed,
    });

    await user.tab();

    expect(field.value).toBe(shown);
    expect(value()).toBe(amount);
  });

  it('groups digits with dots live as the user types', async () => {
    const { user, field, value, onValueChange } = setup();

    await user.type(field, '100');
    expect(field.value).toBe('100');
    expect(value()).toBe('100');

    await user.type(field, '0');
    expect(field.value).toBe('1.000');
    expect(value()).toBe('1000');

    await user.type(field, '000');
    expect(field.value).toBe('1.000.000');
    expect(value()).toBe('1000000');
    expect(onValueChange).toHaveBeenLastCalledWith(1_000_000n, {
      status: 'valid',
      text: '1.000.000',
    });
  });

  it('groups pasted ungrouped digits live', async () => {
    const { user, field, value } = setup();

    await user.click(field);
    await user.paste('1000000');

    expect(field.value).toBe('1.000.000');
    expect(value()).toBe('1000000');
  });

  it('re-groups when deleting digits and preserves caret when editing in the middle', async () => {
    const { user, field, value } = setup();

    await user.type(field, '1000');
    expect(field.value).toBe('1.000');

    await user.keyboard('{Backspace}');
    expect(field.value).toBe('100');
    expect(value()).toBe('100');

    await user.type(field, '0');
    expect(field.value).toBe('1.000');

    field.setSelectionRange(1, 1);
    await user.keyboard('5');
    expect(field.value).toBe('15.000');
    expect(value()).toBe('15000');
    expect(field.selectionStart).toBe(2);
  });

  it('deletes the adjacent digit when backspacing or deleting across an auto dot', async () => {
    const { user, field, value } = setup({ initial: 15_000n });

    await user.click(field);
    field.setSelectionRange(3, 3); // "15.|000"
    await user.keyboard('{Backspace}');
    expect(field.value).toBe('1.000');
    expect(value()).toBe('1000');
    expect(field.selectionStart).toBe(1);

    await user.clear(field);
    await user.type(field, '15000');
    field.setSelectionRange(2, 2); // "15|.000"
    await user.keyboard('{Delete}');
    expect(field.value).toBe('1.500');
    expect(value()).toBe('1500');
    expect(field.selectionStart).toBe(3);
  });

  it('keeps decimal shorthand like 1.2tr and fast 1500k while still rejecting explicit 1.500k', async () => {
    const { user, field, value } = setup();

    await user.type(field, '1.25tr');
    expect(field.value).toBe('1.25tr');
    expect(value()).toBe('1250000');
    await user.tab();
    expect(field.value).toBe('1.250.000');

    await user.clear(field);
    await user.type(field, '1500k');
    expect(field.value).toBe('1500k');
    expect(value()).toBe('1500000');
    await user.tab();
    expect(field.value).toBe('1.500.000');

    await user.clear(field);
    await user.type(field, '1.500k');
    expect(value()).toBe('null');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
  });

  it('formats on Enter', async () => {
    const { user, field } = setup();

    await user.type(field, '35k{Enter}');

    expect(field.value).toBe('35.000');
    expect(document.activeElement).toBe(field);
  });

  it('leaves the text alone when Enter ends a composition', async () => {
    const { user, field } = setup();
    await user.type(field, '35k');

    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });

    expect(field.value).toBe('35k');
  });

  it('reports unreadable text and complains only after leaving', async () => {
    const { user, field, value, onValueChange } = setup();

    await user.type(field, 'abc');

    expect(value()).toBe('null');
    expect(onValueChange).toHaveBeenLastCalledWith(null, {
      status: 'invalid',
      text: 'abc',
    });
    expect(screen.queryByRole('alert')).toBeNull();

    await user.tab();

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(UNREADABLE);
    expect(field.value).toBe('abc');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(field.getAttribute('aria-describedby')).toBe(alert.id);
  });

  it.each(['007', '35kk'])(
    'rejects "%s" with the canvas message',
    async (typed) => {
      const { user, field, value } = setup();

      await user.type(field, `${typed}{Enter}`);

      const alert = screen.getByRole('alert');
      expect(alert.textContent).toBe(UNREADABLE);
      expect(value()).toBe('null');
      expect(field.value).toBe(typed);
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(field.getAttribute('aria-describedby')).toBe(alert.id);
    },
  );

  it('keeps the error while the text stays unreadable', async () => {
    const { user, field } = setup();
    await user.type(field, '007');
    await user.tab();

    await user.type(field, 'x');

    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);

    await user.clear(field);
    await user.type(field, '35k');

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports a cleared field as empty without an error', async () => {
    const { user, field, value, onValueChange } = setup({ initial: 35_000n });

    await user.clear(field);
    await user.tab();

    expect(value()).toBe('null');
    expect(onValueChange).toHaveBeenLastCalledWith(null, {
      status: 'empty',
      text: '',
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a caller error until the text has its own', async () => {
    const { user, field } = setup({ error: 'Nhập số tiền.' });

    expect(screen.getByRole('alert').textContent).toBe('Nhập số tiền.');
    expect(field.getAttribute('aria-invalid')).toBe('true');

    await user.type(field, 'abc');
    await user.tab();

    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
  });

  it.each([
    ['1', '1', '1'],
    ['20', '20', '20'],
    ['999', '999', '999'],
    ['20đ', '20', '20'],
    ['0,5k', '500', '500'],
  ])(
    'reads %s, an amount below 1000 (ADR-094)',
    async (typed, amount, shown) => {
      const { user, field, value } = setup();

      await user.type(field, typed);
      await user.tab();

      expect(value()).toBe(amount);
      expect(field.value).toBe(shown);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('reads zeros as 0 only where the amount may be nothing', async () => {
    const { user, field, value, onValueChange } = setup({ allowZero: true });

    await user.type(field, '0');
    await user.tab();

    expect(value()).toBe('0');
    expect(onValueChange).toHaveBeenLastCalledWith(0n, {
      status: 'valid',
      text: '0',
    });
    expect(field.value).toBe('0');
    expect(screen.queryByRole('alert')).toBeNull();

    await user.clear(field);
    await user.type(field, 'abc');
    await user.tab();

    expect(value()).toBe('null');
    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
  });

  it('takes a zero for unreadable text by itself', async () => {
    const { user, field, value } = setup();

    await user.type(field, '0');
    await user.tab();

    expect(value()).toBe('null');
    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
  });

  describe('quick-add chips', () => {
    it('counts an empty field as zero and keeps adding', async () => {
      const { user, field, value, button, onValueChange } = setup();

      await user.click(button('+10k'));
      await user.click(button('+500k'));

      expect(field.value).toBe('510.000');
      expect(value()).toBe('510000');
      expect(onValueChange).toHaveBeenLastCalledWith(510_000n, {
        status: 'valid',
        text: '510.000',
      });
    });

    it('adds to typed shorthand', async () => {
      const { user, field, value, button } = setup();
      await user.type(field, '35k');

      await user.click(button('+50k'));

      expect(field.value).toBe('85.000');
      expect(value()).toBe('85000');
    });

    it('adds to an amount below the bare minimum', async () => {
      const { user, field, value, button } = setup();
      await user.type(field, '0,5k');

      await user.click(button('+10k'));

      expect(value()).toBe('10500');
      expect(field.value).toBe('10.500');
    });

    it('does not throw away unreadable text', async () => {
      const { user, field, button, onValueChange } = setup();
      await user.type(field, 'abc');
      onValueChange.mockClear();

      await user.click(button('+100k'));

      expect(field.value).toBe('abc');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('disables a chip that would pass the largest amount', () => {
      const { button } = setup({ initial: 999_999_999_949_999n });

      expect(button('+10k').disabled).toBe(false);
      expect(button('+50k').disabled).toBe(false);
      expect(button('+100k').disabled).toBe(true);
      expect(button('+500k').disabled).toBe(true);
    });

    it('does not submit a surrounding form', () => {
      const { button } = setup();

      expect(button('+10k').type).toBe('button');
    });
  });

  describe('when the caller replaces the value', () => {
    it('shows the new amount and drops the old error', async () => {
      const { user, field, button } = setup();
      await user.type(field, 'abc');

      await user.click(button('replace'));

      expect(field.value).toBe('72.000');
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('clears the field', async () => {
      const { user, field, button } = setup();
      await user.type(field, '35k');

      await user.click(button('clear'));

      expect(field.value).toBe('');
    });

    it('follows a return to an amount that was typed before', async () => {
      const { user, field, button } = setup();
      await user.type(field, '35k');

      await user.click(button('replace'));
      await user.click(button('restore'));

      expect(field.value).toBe('35.000');
    });
  });

  it.each([
    ['expense', '\u2212', 'text-text'],
    ['income', '+', 'text-success'],
    ['transfer', '', 'text-text-muted'],
  ] as const)('signs an %s with %s in %s', (kind, sign, color) => {
    const { field } = setup({ kind });
    const amount = field.parentElement!.parentElement!;

    expect(amount.firstElementChild!.textContent).toBe(sign);
    expect(amount.className.split(' ')).toContain(color);
  });

  it('focuses the amount input when tapping the amount row and keeps min 44px hit box', async () => {
    const { user, field } = setup();
    const row = field.closest('[data-amount-row]')!;

    expect(field.parentElement!.className.split(' ')).toContain('min-w-11');
    expect(field.className.split(' ')).toContain('min-h-11');

    await user.click(row);

    expect(document.activeElement).toBe(field);
  });

  it('keeps 30px quick-add chips at 44px to touch on a phone', () => {
    const { button } = setup();

    expect(button('+10k').className.split(' ')).toEqual(
      expect.arrayContaining([
        'h-7.5',
        'bg-surface',
        'max-md:after:-inset-y-2',
      ]),
    );
  });

  it('places extra content beside the label', () => {
    setup({ headerEnd: <span>Chi hay Thu</span> });

    expect(screen.getByText('Chi hay Thu')).toBeDefined();
  });
});

describe('MoneyInput with English amounts (ADR-092)', () => {
  it.each([
    ['150,000', '150000', '150.000'],
    ['1,500,000', '1500000', '1.500.000'],
    ['1,500', '1500', '1.500'],
    ['2.5m', '2500000', '2.500.000'],
    ['2,5m', '2500000', '2.500.000'],
    ['2 mil', '2000000', '2.000.000'],
    ['2 million', '2000000', '2.000.000'],
    ['1500m', '1500000000', '1.500.000.000'],
  ])('reads %s typed key by key', async (typed, amount, shown) => {
    const { user, field, value, onValueChange } = setup();

    await user.type(field, typed);

    expect(value()).toBe(amount);
    expect(onValueChange.mock.lastCall![1].status).toBe('valid');
    await user.tab();
    expect(field.value).toBe(shown);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['2 m', '2.500m', '1,500m', '1,500 million', '1500,000'])(
    'does not read %s',
    async (typed) => {
      const { user, field, value } = setup();

      await user.type(field, typed);
      await user.tab();

      expect(value()).toBe('null');
      expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
    },
  );
});

describe('MoneyInput look', () => {
  const show = () => {
    render(
      <MoneyInput label="Số tiền" value={35_000n} onValueChange={vi.fn()} />,
    );
    const input = screen.getByRole('textbox', { name: 'Số tiền' });
    return {
      input,
      panel: screen.getByText('Số tiền').parentElement!.parentElement!,
      currency: screen.getByText('₫'),
    };
  };

  it('draws a 36px amount with a 22px ₫ on a surface panel', () => {
    const { panel, currency, input } = show();

    expect(panel.className.split(' ')).toEqual(
      expect.arrayContaining(['rounded-notice', 'bg-surface-2', 'p-4']),
    );
    expect(input.closest('.items-baseline')!.className).toContain(
      'text-[36px]',
    );
    expect(currency.className).toContain('text-[22px]');
  });

  it('says what it cannot read with the shared message', async () => {
    show();
    const input = screen.getByRole('textbox', { name: 'Số tiền' });

    await userEvent.clear(input);
    await userEvent.type(input, 'abc');
    await userEvent.tab();

    expect(screen.getByRole('alert').textContent).toBe(UNREADABLE);
  });
});
