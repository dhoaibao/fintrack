import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimePicker, type TimePickerProps } from './time-picker.js';

const classes = (element: Element) => element.className.split(' ');

function show(props: Partial<TimePickerProps> = {}) {
  const onValueChange = vi.fn();
  render(
    <>
      <TimePicker
        label="Giờ"
        now="14:07"
        onValueChange={onValueChange}
        {...props}
      />
      <button type="button">Sau</button>
    </>,
  );
  return onValueChange;
}

const input = () => screen.getByRole<HTMLInputElement>('textbox');
const trigger = () => screen.getByRole('button', { name: 'Giờ' });
const layer = () => screen.getByRole('dialog', { name: 'Giờ' });
const column = (name: string) => within(layer()).getByRole('listbox', { name });
const chosen = (name: string) =>
  within(column(name)).queryByRole('option', { selected: true })?.textContent;
const press = (name: string) =>
  userEvent.click(within(layer()).getByRole('button', { name }));

async function type(text: string) {
  await userEvent.clear(input());
  await userEvent.type(input(), `${text}{Enter}`);
}

afterEach(() => vi.unstubAllGlobals());

describe('TimePicker field', () => {
  it.each([
    ['1230', '12:30'],
    ['12h30', '12:30'],
    ['12:30', '12:30'],
    ['930', '09:30'],
    ['9h', '09:00'],
  ])('reads %s as %s', async (text, time) => {
    const onValueChange = show();

    await type(text);

    expect(onValueChange.mock.calls).toEqual([[time]]);
    expect(input().value).toBe(time);
  });

  it('reads the text when it loses the focus', async () => {
    const onValueChange = show();

    await userEvent.type(input(), '8h15');
    await userEvent.tab();

    expect(onValueChange.mock.calls).toEqual([['08:15']]);
  });

  it.each(['25h', 'trưa', ''])(
    'goes back to the last time after %j',
    async (text) => {
      const onValueChange = show({ defaultValue: '12:30' });

      await userEvent.clear(input());
      if (text) await userEvent.type(input(), text);
      await userEvent.tab();

      expect(onValueChange).not.toHaveBeenCalled();
      expect(input().value).toBe('12:30');
    },
  );

  it('marks 30 in the minute column after 12h30', async () => {
    show();

    await type('12h30');
    await userEvent.click(trigger());

    expect(chosen('Giờ')).toBe('12');
    expect(chosen('Phút')).toBe('30');
  });

  it('shows an error and a disabled field', () => {
    show({ error: 'Giờ không hợp lệ', disabled: true });

    expect(screen.getByRole('alert').textContent).toBe('Giờ không hợp lệ');
    expect(input().disabled).toBe(true);
    expect((trigger() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('TimePicker columns', () => {
  it('steps the minutes by five with the keyboard and confirms', async () => {
    const onValueChange = show({ defaultValue: '12:30' });

    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(column('Giờ'));
    expect(within(column('Phút')).getAllByRole('option')).toHaveLength(12);
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    expect(document.activeElement).toBe(column('Phút'));
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
    expect(chosen('Phút')).toBe('35');
    await userEvent.keyboard('{Enter}');

    expect(onValueChange.mock.calls).toEqual([['13:35']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['1230', '12', '12:30'],
    ['25h', '08', '08:00'],
  ])(
    'opens with ArrowDown on what %s leaves in the field',
    async (text, hour, time) => {
      const onValueChange = show({ defaultValue: '08:00' });

      await userEvent.clear(input());
      await userEvent.type(input(), `${text}{ArrowDown}`);
      expect(chosen('Giờ')).toBe(hour);
      await userEvent.keyboard('{Enter}');

      expect(onValueChange.mock.calls).toEqual(
        time === '08:00' ? [] : [[time]],
      );
      expect(input().value).toBe(time);
    },
  );

  it('opens with the clock button on the time just typed', async () => {
    const onValueChange = show({ defaultValue: '08:00' });

    await userEvent.clear(input());
    await userEvent.type(input(), '1230');
    await userEvent.click(trigger());
    expect(chosen('Giờ')).toBe('12');
    await press('Xong');

    expect(onValueChange.mock.calls).toEqual([['12:30']]);
  });

  it('moves from a typed minute to the rows around it', async () => {
    show({ defaultValue: '12:32' });

    await userEvent.click(trigger());
    expect(chosen('Phút')).toBeUndefined();
    expect(column('Phút').hasAttribute('aria-activedescendant')).toBe(false);
    column('Phút').focus();
    await userEvent.keyboard('{ArrowDown}');

    expect(chosen('Phút')).toBe('35');
  });

  it('starts at now without a value and takes it with Bây giờ', async () => {
    const onValueChange = show();

    await userEvent.click(trigger());
    expect(chosen('Giờ')).toBe('14');
    await press('Bây giờ');

    expect(onValueChange.mock.calls).toEqual([['14:07']]);
    expect(input().value).toBe('14:07');
  });

  it('keeps the time when closed without Xong', async () => {
    const onValueChange = show({ defaultValue: '12:30' });

    await userEvent.click(trigger());
    await userEvent.click(
      within(column('Giờ')).getByRole('option', { name: '15' }),
    );
    await userEvent.keyboard('{Escape}');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(input().value).toBe('12:30');
  });

  it('floats from 768px with its actions under the columns', async () => {
    show();

    await userEvent.click(trigger());

    expect(classes(layer())).toEqual(
      expect.arrayContaining(['shadow-popover', 'w-50']),
    );
  });

  it('opens a sheet on a phone with its actions at the bottom', async () => {
    vi.stubGlobal('innerWidth', 390);
    show();

    await userEvent.click(trigger());

    expect(classes(layer())).toContain('rounded-t-sheet');
    const done = within(layer()).getByRole('button', { name: 'Xong' });
    expect(classes(done)).toContain('h-11');
    expect(classes(done.parentElement!)).toContain('shrink-0');
    expect(classes(column('Giờ').querySelector('[role="option"]')!)).toContain(
      'max-md:h-11',
    );
  });
});
