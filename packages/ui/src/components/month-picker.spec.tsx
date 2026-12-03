import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MonthPicker, type MonthPickerProps } from './month-picker.js';

const classes = (element: Element) => element.className.split(' ');

function show(props: Partial<MonthPickerProps> = {}) {
  const onValueChange = vi.fn();
  render(
    <MonthPicker
      label="Kỳ ngân sách"
      today="2026-12-16"
      onValueChange={onValueChange}
      {...props}
    />,
  );
  return onValueChange;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const layer = () => screen.getByRole('dialog', { name: 'Kỳ ngân sách' });
const focused = () => document.activeElement?.getAttribute('aria-label');
const disabled = (name: string) => (button(name) as HTMLButtonElement).disabled;

afterEach(() => vi.unstubAllGlobals());

describe('MonthPicker', () => {
  it('lays the 44px of its arrows over the month beside them', () => {
    show();

    // jsdom lays nothing out, so this holds the rules that keep the 44px.
    for (const name of ['Tháng trước', 'Tháng sau']) {
      expect(classes(button(name))).toEqual(
        expect.arrayContaining([
          'max-md:relative',
          'max-md:z-1',
          'max-md:after:-inset-1.75',
        ]),
      );
    }
  });

  it('steps by a month across a year end', async () => {
    const onValueChange = show();
    expect(button('Tháng 12/2026')).toBeDefined();

    await press('Tháng sau');
    expect(button('Tháng 1/2027')).toBeDefined();
    await press('Tháng trước');
    await press('Tháng trước');

    expect(onValueChange.mock.calls).toEqual([
      ['2027-01'],
      ['2026-12'],
      ['2026-11'],
    ]);
  });

  it('picks from a grid of twelve months of the year shown', async () => {
    const onValueChange = show({ note: 'Kỳ ngân sách bắt đầu ngày 1' });

    await press('Tháng 12/2026');
    const grid = within(layer()).getByRole('grid', { name: '2026' });
    expect(grid.textContent).toBe('T1T2T3T4T5T6T7T8T9T10T11T12');
    expect(within(layer()).getByText('Kỳ ngân sách bắt đầu ngày 1'));
    await press('2027');
    await press('Tháng 3/2027');

    expect(onValueChange.mock.calls).toEqual([['2027-03']]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Tháng 3/2027'));
  });

  it.each([
    ['{ArrowLeft}', 'Tháng 11/2026'],
    ['{ArrowRight}', 'Tháng 1/2027'],
    ['{ArrowUp}', 'Tháng 8/2026'],
    ['{ArrowDown}', 'Tháng 4/2027'],
    ['{Home}', 'Tháng 1/2026'],
    ['{PageUp}', 'Tháng 12/2025'],
  ])('moves the focus with %s to %s', async (keys, month) => {
    show();

    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(focused()).toBe('Tháng 12/2026');
    await userEvent.keyboard(keys);

    expect(focused()).toBe(month);
  });

  it('picks with the keyboard', async () => {
    const onValueChange = show();

    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}{ArrowLeft}{Enter}');

    expect(onValueChange.mock.calls).toEqual([['2026-11']]);
  });

  it('comes back to this month with the link', async () => {
    const onValueChange = show({ defaultValue: '2025-03' });

    await press('Tháng 3/2025');
    await press('Tháng này');

    expect(onValueChange.mock.calls).toEqual([['2026-12']]);
  });

  it('stops at the first and the last month allowed', async () => {
    show({ min: '2026-11', max: '2026-12' });

    expect(disabled('Tháng sau')).toBe(true);
    expect(disabled('Tháng trước')).toBe(false);
    await press('Tháng 12/2026');

    expect(disabled('2025')).toBe(true);
    expect(disabled('2027')).toBe(true);
    expect(disabled('Tháng 10/2026')).toBe(true);
    expect(disabled('Tháng 11/2026')).toBe(false);
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(focused()).toBe('Tháng 11/2026');
  });

  it('floats from 768px', async () => {
    show();

    await press('Tháng 12/2026');

    expect(classes(layer())).toEqual(
      expect.arrayContaining(['shadow-popover', 'w-70']),
    );
  });

  it('opens a sheet on a phone with its action at the bottom', async () => {
    vi.stubGlobal('innerWidth', 390);
    show();

    await press('Tháng 12/2026');

    expect(classes(layer())).toContain('rounded-t-sheet');
    const now = within(layer()).getByRole('button', { name: 'Tháng này' });
    expect(classes(now)).toContain('h-11');
    expect(classes(now.parentElement!)).toContain('shrink-0');
  });
});
