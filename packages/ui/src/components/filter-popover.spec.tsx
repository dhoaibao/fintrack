import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppliedFilters,
  FilterAmountRange,
  FilterChips,
  FilterOption,
  FilterPopover,
  FilterSection,
  type AmountRange,
} from './filter-popover.js';

const classes = (element: Element) => element.className.split(' ');

const calls = {
  apply: vi.fn(),
  clear: vi.fn(),
  more: vi.fn(),
  amount: vi.fn(),
};

function Example({ count }: { count?: number }) {
  const [checked, setChecked] = useState(false);
  const [wallets, setWallets] = useState<string[]>([]);
  const [amount, setAmount] = useState<AmountRange>({ min: null, max: null });

  return (
    <FilterPopover
      count={count}
      applyLabel="Áp dụng · 27 giao dịch"
      onApply={calls.apply}
      onClear={() => {
        calls.clear();
        setAmount({ min: null, max: null });
      }}
    >
      <FilterSection
        heading="Danh mục"
        more={{ label: 'Xem thêm 6 danh mục', onClick: calls.more }}
      >
        <FilterOption checked={checked} onCheckedChange={setChecked} count={18}>
          Ăn uống
        </FilterOption>
      </FilterSection>
      <FilterSection heading="Ví">
        <FilterChips
          allLabel="Tất cả"
          options={[{ value: 'momo', label: 'MoMo' }]}
          value={wallets}
          onValueChange={setWallets}
        />
      </FilterSection>
      <FilterSection heading="Số tiền">
        <FilterAmountRange
          value={amount}
          onValueChange={(next) => {
            calls.amount(next);
            setAmount(next);
          }}
        />
      </FilterSection>
    </FilterPopover>
  );
}

const trigger = () => screen.getByRole('button', { name: /^Lọc/ });
const layer = () => screen.getByRole('dialog', { name: 'Lọc' });
const button = (name: string) => within(layer()).getByRole('button', { name });
const field = (name: string) =>
  within(layer()).getByRole<HTMLInputElement>('textbox', { name });
const pressed = (name: string) => button(name).getAttribute('aria-pressed');

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('FilterPopover', () => {
  it('reads Lọc, or how many filters apply with a primary stroke', () => {
    const { rerender } = render(<Example />);
    expect(trigger().textContent).toBe('Lọc');
    expect(classes(trigger())).not.toContain('border-primary');

    rerender(<Example count={3} />);

    expect(trigger().textContent).toBe('Lọc · 3');
    expect(classes(trigger())).toContain('border-primary');
  });

  it('names its sections', async () => {
    render(<Example />);

    await userEvent.click(trigger());

    expect(
      within(layer())
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-labelledby'))
        .map((id) => document.getElementById(id!)!.textContent),
    ).toEqual(['Danh mục', 'Ví', 'Số tiền']);
  });

  it('toggles a row with Space and chips with their pressed state', async () => {
    render(<Example />);
    await userEvent.click(trigger());
    const box = within(layer()).getByRole<HTMLInputElement>('checkbox', {
      name: /Ăn uống/,
    });

    box.focus();
    await userEvent.keyboard(' ');
    expect(box.checked).toBe(true);

    expect(pressed('Tất cả')).toBe('true');
    button('MoMo').focus();
    await userEvent.keyboard('{Enter}');
    expect(pressed('MoMo')).toBe('true');
    expect(pressed('Tất cả')).toBe('false');
    await userEvent.click(button('Tất cả'));
    expect(pressed('MoMo')).toBe('false');
  });

  it('reads amounts as đồng, and gives null for what it cannot read', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    await userEvent.type(field('Từ'), '50k');
    expect(calls.amount).toHaveBeenLastCalledWith({ min: 50_000n, max: null });
    expect(field('Từ').value).toBe('50k');

    await userEvent.type(field('Tối đa'), 'abc');
    await userEvent.tab();
    expect(calls.amount).toHaveBeenLastCalledWith({ min: 50_000n, max: null });
    expect(field('Tối đa').getAttribute('aria-invalid')).toBe('true');
    expect(within(layer()).getByRole('alert').textContent).toBe(
      'Không đọc được số tiền. Thử “35k”.',
    );
  });

  it('clears text that gave no amount', async () => {
    render(<Example />);
    await userEvent.click(trigger());
    await userEvent.type(field('Tối đa'), 'abc');
    await userEvent.tab();

    await userEvent.click(button('Xóa lọc'));

    expect(field('Tối đa').value).toBe('');
    expect(within(layer()).queryByRole('alert')).toBeNull();
  });

  it('empties unreadable text when its caller replaces the range', async () => {
    function Cleared() {
      const [range, setRange] = useState<AmountRange>({ min: null, max: null });
      return (
        <>
          <FilterAmountRange value={range} onValueChange={setRange} />
          <button
            type="button"
            onClick={() => setRange({ min: null, max: null })}
          >
            Xóa từ ngoài
          </button>
        </>
      );
    }
    render(<Cleared />);
    const least = () =>
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Từ' });

    await userEvent.type(least(), 'abc');
    // The report of unreadable text is not taken for a replacement.
    expect(least().value).toBe('abc');

    await userEvent.click(screen.getByRole('button', { name: 'Xóa từ ngoài' }));

    expect(least().value).toBe('');
  });

  it.each([
    ['150,000', 150_000n],
    ['2.5m', 2_500_000n],
    ['5', 5n],
  ])('reads the amount %s (ADR-092, ADR-094)', async (typed, amount) => {
    const change = vi.fn();
    function Kept() {
      const [range, setRange] = useState<AmountRange>({ min: null, max: null });
      return (
        <FilterAmountRange
          value={range}
          onValueChange={(next) => {
            setRange(next);
            change(next);
          }}
        />
      );
    }
    render(<Kept />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Từ' }), typed);
    await userEvent.tab();

    expect(change).toHaveBeenLastCalledWith({ min: amount, max: null });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('clears and applies once each', async () => {
    render(<Example />);
    await userEvent.click(trigger());
    await userEvent.type(field('Từ'), '50k');

    await userEvent.click(button('Xóa lọc'));
    expect(calls.clear).toHaveBeenCalledOnce();
    expect(field('Từ').value).toBe('');
    await userEvent.click(button('Xem thêm 6 danh mục'));
    expect(calls.more).toHaveBeenCalledOnce();
    await userEvent.click(button('Áp dụng · 27 giao dịch'));

    expect(calls.apply).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('floats from 768px', async () => {
    render(<Example />);

    await userEvent.click(trigger());

    expect(classes(layer())).toEqual(
      expect.arrayContaining(['shadow-popover', 'w-72.5']),
    );
  });

  it('opens a sheet on a phone with its actions at the bottom', async () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Example />);

    await userEvent.click(trigger());

    expect(classes(layer())).toContain('rounded-t-sheet');
    expect(classes(button('Xóa lọc'))).toContain('h-11');
    expect(classes(button('Xóa lọc').parentElement!)).toContain('shrink-0');
    expect(classes(button('MoMo'))).toContain('max-md:after:-inset-y-2');
  });
});

describe('AppliedFilters', () => {
  it('takes away one filter or all of them', async () => {
    const remove = vi.fn();
    const clear = vi.fn();
    render(
      <AppliedFilters
        filters={[
          { key: 'amount', label: 'Từ 50.000 ₫', onRemove: remove },
          { key: 'wallet', label: 'MoMo', onRemove: vi.fn() },
        ]}
        onClearAll={clear}
      />,
    );

    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Xóa lọc Từ 50.000 ₫',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Xóa tất cả' }));

    expect(remove).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledOnce();
  });

  it('keeps "Xóa tất cả" off the touch area of the button before it', () => {
    render(
      <AppliedFilters
        filters={[{ key: 'wallet', label: 'MoMo', onRemove: vi.fn() }]}
        onClearAll={vi.fn()}
      />,
    );

    // jsdom lays nothing out, so this holds the rule that keeps the 44px.
    expect(
      classes(screen.getByRole('button', { name: 'Xóa tất cả' })),
    ).toContain('max-md:ml-0.5');
  });

  it('draws nothing without a filter', () => {
    const { container } = render(
      <AppliedFilters filters={[]} onClearAll={vi.fn()} />,
    );

    expect(container.textContent).toBe('');
  });
});
