import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatePicker, type DatePickerProps } from './date-picker.js';

const classes = (element: Element) => element.className.split(' ');

function show(props: Partial<DatePickerProps> = {}) {
  const onValueChange = vi.fn();
  render(
    <DatePicker
      label="Ngày"
      today="2026-12-16"
      onValueChange={onValueChange}
      {...props}
    />,
  );
  return onValueChange;
}

const field = () => screen.getByRole('button', { name: /^Ngày/ });
const layer = () => screen.getByRole('dialog', { name: 'Ngày' });
const day = (name: string) => within(layer()).getByRole('button', { name });
const chip = (name: string) => within(layer()).getByRole('button', { name });
const focused = () => document.activeElement?.getAttribute('aria-label');

async function openByKeyboard() {
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
}

afterEach(() => vi.unstubAllGlobals());

describe('DatePicker', () => {
  it('reads the value as dd/mm/yyyy and the placeholder without one', () => {
    show({ value: '2026-12-06' });

    expect(field().textContent).toBe('06/12/2026');
  });

  it('opens on today and picks the day a week on with the keyboard', async () => {
    const onValueChange = show();
    expect(field().textContent).toBe('Chọn…');

    await openByKeyboard();
    expect(focused()).toBe('16/12/2026');
    expect(day('16/12/2026').getAttribute('aria-current')).toBe('date');
    expect(classes(day('16/12/2026').querySelector('.size-8\\.5')!)).toContain(
      'border-primary',
    );

    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onValueChange.mock.calls).toEqual([['2026-12-23']]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(field().textContent).toBe('23/12/2026');
    expect(document.activeElement).toBe(field());
  });

  it('starts weeks on Monday', async () => {
    show();

    await userEvent.click(field());
    const [header, first] = within(layer()).getAllByRole('row');

    expect(header!.textContent).toBe('T2T3T4T5T6T7CN');
    expect(
      within(first!).getAllByRole('button')[0]!.getAttribute('aria-label'),
    ).toBe('30/11/2026');
  });

  it.each([
    ['{ArrowLeft}', '15/12/2026'],
    ['{ArrowRight}', '17/12/2026'],
    ['{ArrowUp}', '09/12/2026'],
    ['{Home}', '14/12/2026'],
    ['{End}', '20/12/2026'],
    ['{PageUp}', '16/11/2026'],
    ['{PageDown}', '16/01/2027'],
    ['{ArrowDown}{ArrowDown}{ArrowDown}', '06/01/2027'],
  ])('moves the focus with %s to %s', async (keys, date) => {
    show({ value: '2026-12-16' });

    await openByKeyboard();
    await userEvent.keyboard(keys);

    expect(focused()).toBe(date);
    expect(
      within(layer())
        .getAllByRole('button')
        .filter((button) => button.hasAttribute('data-cursor')),
    ).toHaveLength(1);
  });

  it('keeps the value when Escape closes it', async () => {
    const onValueChange = show({ value: '2026-12-16' });

    await openByKeyboard();
    await userEvent.keyboard('{ArrowRight}{Escape}');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(field().textContent).toBe('16/12/2026');
  });

  it.each([
    ['Hôm nay', '2026-12-16'],
    ['Hôm qua', '2026-12-15'],
  ])('picks with the chip %s', async (name, date) => {
    const onValueChange = show();

    await userEvent.click(field());
    await userEvent.click(chip(name));

    expect(onValueChange.mock.calls).toEqual([[date]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves the grid with the month buttons', async () => {
    show();

    await userEvent.click(field());
    await userEvent.click(chip('Tháng 1, 2027'));

    expect(within(layer()).getByRole('grid', { name: 'Tháng 1, 2027' }));
  });

  it('names marked days and explains the marks', async () => {
    show({
      marks: [
        { date: '2026-12-19', kind: 'debt' },
        { date: '2026-12-19', kind: 'recurring' },
        { date: '2026-12-25', kind: 'recurring' },
      ],
    });

    await userEvent.click(field());

    expect(day('19/12/2026, Hạn trả nợ, Lịch định kỳ')).toBeDefined();
    expect(
      day('25/12/2026, Lịch định kỳ').querySelector('.bg-text-muted'),
    ).not.toBeNull();
    expect(within(layer()).getByRole('list').textContent).toBe(
      'Hôm nayHạn trả nợLịch định kỳ',
    );
  });

  it('opens a sheet on a phone and holds the day until confirmed', async () => {
    vi.stubGlobal('innerWidth', 390);
    const onValueChange = show();

    await userEvent.click(field());
    expect(classes(layer())).toContain('rounded-t-sheet');
    expect(focused()).toBe('16/12/2026');
    expect(chip('Chọn ngày').getAttribute('aria-pressed')).toBe('false');
    expect(chip('Chọn 16/12')).toBeDefined();
    expect(classes(day('19/12/2026'))).toContain('max-md:h-11');
    expect(classes(chip('Hôm nay').parentElement!)).toContain('pt-1');

    await userEvent.click(day('19/12/2026'));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(
      within(layer())
        .getByRole('button', { name: 'Chọn ngày' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    await userEvent.click(chip('Chọn 19/12'));

    expect(onValueChange.mock.calls).toEqual([['2026-12-19']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drops the held day on Huỷ', async () => {
    vi.stubGlobal('innerWidth', 390);
    const onValueChange = show({ value: '2026-12-16' });

    await userEvent.click(field());
    await userEvent.click(day('19/12/2026'));
    await userEvent.click(chip('Huỷ'));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(field().textContent).toBe('16/12/2026');
  });

  it('shows an error under the field', () => {
    show({ error: 'Chọn một ngày' });

    expect(screen.getByRole('alert').textContent).toBe('Chọn một ngày');
    expect(field().getAttribute('aria-describedby')).toBe(
      screen.getByRole('alert').id,
    );
  });
});

describe('DatePicker from a chip', () => {
  const words = (date: string) => (date === '2026-12-16' ? 'Hôm nay' : date);

  it('names the chip by its label and words, and hides the label', () => {
    show({ chip: true, value: '2026-12-16', formatValue: words });

    expect(screen.getByRole('button', { name: 'Ngày Hôm nay' })).toBe(field());
    expect(classes(field())).toEqual(
      expect.arrayContaining(['min-h-7.5', 'rounded-icon-sm', 'bg-surface-2']),
    );
    expect(classes(screen.getByText('Ngày'))).toContain('sr-only');
  });

  it('picks a day and takes the focus back', async () => {
    const onValueChange = show({ chip: true });
    expect(classes(field())).toContain('bg-warning-soft');

    await openByKeyboard();
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onValueChange.mock.calls).toEqual([['2026-12-23']]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(field().textContent).toBe('23/12/2026');
    expect(document.activeElement).toBe(field());
  });

  it('closes with Escape without a change', async () => {
    const onValueChange = show({ chip: true, value: '2026-12-16' });

    await openByKeyboard();
    await userEvent.keyboard('{ArrowDown}{Escape}');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(field());
  });

  it('holds the day in a sheet on a phone until confirmed', async () => {
    vi.stubGlobal('innerWidth', 390);
    const onValueChange = show({ chip: true, value: '2026-12-16' });

    await userEvent.click(field());
    await userEvent.click(day('19/12/2026'));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(chip('Chọn 19/12'));

    expect(onValueChange.mock.calls).toEqual([['2026-12-19']]);
  });
});
