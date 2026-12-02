import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DateRangePicker,
  type DateRangePickerProps,
} from './date-range-picker.js';

const classes = (element: Element) => element.className.split(' ');

function show(props: Partial<DateRangePickerProps> = {}) {
  const onValueChange = vi.fn();
  render(
    <DateRangePicker
      label="Khoảng ngày"
      today="2026-12-16"
      onValueChange={onValueChange}
      {...props}
    />,
  );
  return onValueChange;
}

const field = () => screen.getByRole('button', { name: /^Khoảng ngày/ });
const layer = () => screen.getByRole('dialog', { name: 'Khoảng ngày' });
const button = (name: string) => within(layer()).getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
const open = () => userEvent.click(field());

const old = { from: '2026-12-01', to: '2026-12-16' };

afterEach(() => vi.unstubAllGlobals());

describe('DateRangePicker', () => {
  it.each([
    [old, '01/12 – 16/12/2026'],
    [{ from: '2026-12-20', to: '2027-01-05' }, '20/12/2026 – 05/01/2027'],
  ])('reads %o as %s', (value, text) => {
    show({ value });

    expect(field().textContent).toBe(text);
  });

  it.each([
    ['Tháng này', '2026-12-01', '2026-12-16'],
    ['Tháng trước', '2026-11-01', '2026-11-30'],
    ['7 ngày', '2026-12-10', '2026-12-16'],
    ['30 ngày', '2026-11-17', '2026-12-16'],
  ])('applies the preset %s', async (name, from, to) => {
    const onValueChange = show();

    await open();
    await press(name);
    expect(button(name).getAttribute('aria-pressed')).toBe('true');
    expect(onValueChange).not.toHaveBeenCalled();
    await press('Áp dụng');

    expect(onValueChange.mock.calls).toEqual([[{ from, to }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('takes two days in either order and bands the days between', async () => {
    const onValueChange = show();

    await open();
    expect((button('Áp dụng') as HTMLButtonElement).disabled).toBe(true);
    await press('12/12/2026');
    await press('08/12/2026');
    const selected = within(layer()).getAllByRole('gridcell', {
      selected: true,
    });

    expect(selected).toHaveLength(5);
    expect(
      button('10/12/2026').querySelector('.bg-primary-soft'),
    ).not.toBeNull();
    await press('Áp dụng');
    expect(onValueChange.mock.calls).toEqual([
      [{ from: '2026-12-08', to: '2026-12-12' }],
    ]);
    expect(field().textContent).toBe('08/12 – 12/12/2026');
  });

  it('applies one picked day as a range of that day', async () => {
    const onValueChange = show({ value: old });

    await open();
    await press('09/12/2026');
    await press('Áp dụng');

    expect(onValueChange.mock.calls).toEqual([
      [{ from: '2026-12-09', to: '2026-12-09' }],
    ]);
  });

  it('picks both ends with the keyboard', async () => {
    const onValueChange = show();

    await userEvent.tab();
    await userEvent.keyboard('{Enter}{Enter}{ArrowDown}{Enter}');
    await press('Áp dụng');

    expect(onValueChange.mock.calls).toEqual([
      [{ from: '2026-12-16', to: '2026-12-23' }],
    ]);
  });

  it('returns null on Xóa', async () => {
    const onValueChange = show({ defaultValue: old });

    await open();
    await press('Xóa');

    expect(onValueChange.mock.calls).toEqual([[null]]);
    expect(field().textContent).toBe('Chọn…');
  });

  it('keeps the old range when closed without Áp dụng', async () => {
    const onValueChange = show({ defaultValue: old });

    await open();
    await press('7 ngày');
    await userEvent.keyboard('{Escape}');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(field().textContent).toBe('01/12 – 16/12/2026');
    await open();
    expect(button('Tháng này').getAttribute('aria-pressed')).toBe('true');
  });

  it('floats from 768px with its actions under the grid', async () => {
    vi.stubGlobal('innerWidth', 768);
    show();

    await open();

    expect(classes(layer())).toEqual(
      expect.arrayContaining(['shadow-popover', 'w-70']),
    );
    expect(classes(button('Áp dụng'))).toContain('h-8');
  });

  it('opens a sheet on a phone with its actions at the bottom', async () => {
    vi.stubGlobal('innerWidth', 390);
    show();

    await open();

    expect(classes(layer())).toContain('rounded-t-sheet');
    expect(classes(button('Áp dụng'))).toContain('h-11');
    expect(button('Áp dụng').parentElement!.nextElementSibling).toBeNull();
    expect(classes(button('Áp dụng').parentElement!)).toContain('shrink-0');
  });
});
