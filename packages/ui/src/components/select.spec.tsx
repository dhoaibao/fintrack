import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Tag } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select, type SelectOption, type SelectProps } from './select.js';

const wallets: SelectOption[] = [
  { value: 'tcb', label: 'Techcombank', trailing: '182.400.000 ₫' },
  { value: 'momo', label: 'MoMo' },
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'vcb', label: 'Vietcombank' },
  {
    value: 'zalo',
    label: 'ZaloPay',
    group: 'Đã lưu trữ',
    description: 'Không dùng được cho giao dịch mới',
    disabled: true,
  },
];

function Example(props: Partial<SelectProps>) {
  return <Select label="Ví" options={wallets} defaultValue="cash" {...props} />;
}

const classes = (element: Element) => element.className.split(' ');
const trigger = () =>
  document.querySelector<HTMLButtonElement>('button[aria-haspopup]')!;
const list = () => screen.getByRole('listbox', { name: 'Ví' });
const option = (name: RegExp) => screen.getByRole('option', { name });
const options = () => screen.queryAllByRole('option');
const search = () => screen.getByRole('combobox', { name: 'Tìm kiếm' });

/** The label of the row that the keys are on. */
function active(owner: Element = list()) {
  const id = owner.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : undefined;
}

async function openByKey(key = '{Enter}') {
  trigger().focus();
  await userEvent.keyboard(key);
}

const closedOnTrigger = async () => {
  expect(screen.queryByRole('listbox')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(trigger()));
};

afterEach(() => vi.unstubAllGlobals());

describe('Select, closed', () => {
  it('is named by its label and its value, in the field of the redesign', () => {
    render(<Example />);

    expect(screen.getByRole('button', { name: 'Ví Tiền mặt' })).toBe(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(classes(trigger())).toEqual(
      expect.arrayContaining(['h-10', 'rounded-control', 'border-border']),
    );
    expect(classes(screen.getByText('Ví'))).toContain('text-text-2');
  });

  it('shows a placeholder, and an error in the look of the redesign', () => {
    render(<Example defaultValue={undefined} error="Chọn danh mục để lưu." />);

    expect(trigger().textContent).toBe('Chọn…');
    const error = screen.getByRole('alert');
    expect(trigger().getAttribute('aria-describedby')).toBe(error.id);
    expect(classes(error)).toEqual(
      expect.arrayContaining(['text-caption', 'text-danger']),
    );
    expect(classes(trigger())).toContain('border-danger');
  });

  it('does not open when disabled', async () => {
    render(<Example disabled />);

    await userEvent.click(trigger());

    expect(trigger().disabled).toBe(true);
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('Select by keyboard', () => {
  it.each(['{Enter}', ' ', '{ArrowDown}'])(
    'opens with "%s" on the chosen row, which has a check',
    async (key) => {
      render(<Example />);

      await openByKey(key);

      expect(trigger().getAttribute('aria-expanded')).toBe('true');
      expect(trigger().getAttribute('aria-controls')).toBe(
        screen.getByRole('dialog', { name: 'Ví' }).id,
      );
      await waitFor(() => expect(document.activeElement).toBe(list()));
      expect(active()).toBe('Tiền mặt');
      expect(option(/Tiền mặt/).getAttribute('aria-selected')).toBe('true');
      expect(option(/Tiền mặt/).querySelector('svg')).not.toBeNull();
      expect(option(/MoMo/).getAttribute('aria-selected')).toBe('false');
      expect(option(/MoMo/).querySelector('svg')).toBeNull();
    },
  );

  it('moves with the arrows, Home, and End, past a disabled row', async () => {
    render(<Example />);
    await openByKey();

    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('Vietcombank');
    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('Vietcombank');
    await userEvent.keyboard('{Home}');
    expect(active()).toMatch(/^Techcombank/);
    await userEvent.keyboard('{ArrowUp}');
    expect(active()).toMatch(/^Techcombank/);
    await userEvent.keyboard('{End}');
    expect(active()).toBe('Vietcombank');
  });

  it.each(['{Enter}', ' '])(
    'picks with "%s", closes, and returns the focus',
    async (key) => {
      const onValueChange = vi.fn();
      render(<Example onValueChange={onValueChange} />);
      await openByKey('{ArrowDown}');

      await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard(key);

      expect(onValueChange.mock.calls).toEqual([['vcb']]);
      await closedOnTrigger();
      expect(trigger().textContent).toBe('Vietcombank');
    },
  );

  it('closes with Escape without a change', async () => {
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);
    await openByKey();

    await userEvent.keyboard('{ArrowDown}{Escape}');

    expect(onValueChange).not.toHaveBeenCalled();
    await closedOnTrigger();
    expect(trigger().textContent).toBe('Tiền mặt');
  });

  it('groups the rows and picks no disabled one', async () => {
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);
    await openByKey();

    expect(
      screen.getByRole('group', { name: 'Đã lưu trữ' }).textContent,
    ).toContain('ZaloPay');
    expect(option(/ZaloPay/).getAttribute('aria-disabled')).toBe('true');

    await userEvent.click(option(/ZaloPay/));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(list()).not.toBeNull();
  });

  it('opens on the first row that can be picked when none is chosen', async () => {
    render(
      <Example
        defaultValue={undefined}
        options={[{ ...wallets[0]!, disabled: true }, wallets[1]!]}
      />,
    );

    await openByKey();

    expect(active()).toBe('MoMo');
  });

  it('leaves the value to a caller that holds it', async () => {
    const onValueChange = vi.fn();
    render(<Example value="momo" onValueChange={onValueChange} />);

    await openByKey();
    expect(active()).toBe('MoMo');
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onValueChange).toHaveBeenCalledWith('cash');
    expect(trigger().textContent).toBe('MoMo');
  });

  it('picks with a click', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    await userEvent.click(option(/MoMo/));

    await closedOnTrigger();
    expect(trigger().textContent).toBe('MoMo');
  });
});

describe('Select with search', () => {
  it('opens on the search field, with the chosen row active', async () => {
    render(<Example searchable />);

    await openByKey('{ArrowDown}');

    await waitFor(() => expect(document.activeElement).toBe(search()));
    expect(search().getAttribute('aria-controls')).toBe(list().id);
    expect(search().getAttribute('aria-expanded')).toBe('true');
    expect(active(search())).toBe('Tiền mặt');
    await userEvent.keyboard('{ArrowDown}');
    expect(active(search())).toBe('Vietcombank');
    await userEvent.keyboard('{Home}');
    expect(active(search())).toMatch(/^Techcombank/);
    await userEvent.keyboard('{End}');
    expect(active(search())).toBe('Vietcombank');
  });

  it('filters while typing, and Enter picks the active match', async () => {
    render(<Example searchable />);
    await openByKey();

    await userEvent.keyboard('combank');
    expect(options().map((row) => row.textContent)).toEqual([
      'Techcombank182.400.000 ₫',
      'Vietcombank',
    ]);
    expect(active(search())).toMatch(/^Techcombank/);
    await userEvent.keyboard('{ArrowDown}{Enter}');

    await closedOnTrigger();
    expect(trigger().textContent).toBe('Vietcombank');
  });

  it('matches Vietnamese typed without its marks, with spaces', async () => {
    render(<Example searchable defaultValue="momo" />);
    await openByKey();

    await userEvent.keyboard('tien m');

    expect(options()).toHaveLength(1);
    expect(active(search())).toBe('Tiền mặt');
  });

  it('says that nothing matches, and Enter picks nothing', async () => {
    const onValueChange = vi.fn();
    render(<Example searchable onValueChange={onValueChange} />);
    await openByKey();

    await userEvent.keyboard('xyz{Enter}');

    expect(options()).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toBe('Không có kết quả');
    expect(search().hasAttribute('aria-activedescendant')).toBe(false);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('leaves Enter to an input method that is composing', async () => {
    const onValueChange = vi.fn();
    render(<Example searchable onValueChange={onValueChange} />);
    await openByKey();

    fireEvent.keyDown(search(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(search(), { key: 'Enter', keyCode: 229 });

    expect(onValueChange).not.toHaveBeenCalled();
    expect(list()).not.toBeNull();
  });

  it('starts afresh when opened again', async () => {
    render(<Example searchable />);
    await openByKey();
    await userEvent.keyboard('momo{Escape}');
    await closedOnTrigger();

    await openByKey();

    expect((search() as HTMLInputElement).value).toBe('');
    expect(active(search())).toBe('Tiền mặt');
  });
});

describe('Select below 768px', () => {
  it('opens a sheet titled by the field, with 56px rows and the chosen one checked', async () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Example />);

    await userEvent.click(trigger());

    const sheet = screen.getByRole('dialog', { name: 'Ví' });
    expect(classes(sheet)).toContain('rounded-t-sheet');
    expect(classes(screen.getByRole('button', { name: 'Đóng' }))).toContain(
      'size-9',
    );
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(list());
    for (const row of options()) expect(classes(row)).toContain('min-h-14');
    expect(option(/Tiền mặt/).getAttribute('aria-selected')).toBe('true');
    expect(classes(option(/Tiền mặt/).firstElementChild!)).toContain(
      'border-primary',
    );
    expect(classes(option(/MoMo/).firstElementChild!)).toContain(
      'border-border-strong',
    );

    await userEvent.keyboard('{ArrowDown}{Enter}');

    await closedOnTrigger();
    expect(trigger().textContent).toBe('Vietcombank');
  });

  it('returns the focus from its close button', async () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Example />);
    await userEvent.click(trigger());

    await userEvent.click(screen.getByRole('button', { name: 'Đóng' }));

    await closedOnTrigger();
  });

  it('keeps the keyboard of the phone down until the search field is used', async () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Example searchable />);
    await userEvent.click(trigger());

    expect(document.activeElement).toBe(list());
    await userEvent.type(search(), 'mo');

    expect(options()).toHaveLength(1);
    await userEvent.keyboard('{Enter}');
    await closedOnTrigger();
    expect(trigger().textContent).toBe('MoMo');
  });
});

describe('Select with an action row', () => {
  const action = () => ({ label: 'Tạo ví mới', onSelect: vi.fn() });
  const row = () => option(/Tạo ví mới/);

  it('ends the list with it, and a press calls it without picking a value', async () => {
    const own = action();
    const onValueChange = vi.fn();
    render(<Example action={own} onValueChange={onValueChange} />);
    await userEvent.click(trigger());

    expect(options().at(-1)).toBe(row());
    expect(row().getAttribute('aria-selected')).toBe('false');
    await userEvent.click(row());

    expect(own.onSelect).toHaveBeenCalledTimes(1);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger().textContent).toBe('Tiền mặt');
  });

  it('is reached by the arrow keys after the last option, and by End', async () => {
    const own = action();
    render(<Example action={own} />);
    await openByKey();

    // "Vietcombank" is the last enabled option; the archived one is skipped.
    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('Vietcombank');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(active()).toBe('Tạo ví mới');
    await userEvent.keyboard('{ArrowUp}');
    expect(active()).toBe('Vietcombank');
    await userEvent.keyboard('{End}{Enter}');

    expect(own.onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('is a 56px row of the sheet below 768px', async () => {
    vi.stubGlobal('innerWidth', 390);
    const own = action();
    render(<Example action={own} />);
    await userEvent.click(trigger());

    expect(classes(row())).toContain('min-h-14');
    await userEvent.click(row());

    expect(own.onSelect).toHaveBeenCalledTimes(1);
  });

  it('stands in no list without one', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    expect(options()).toHaveLength(wallets.length);
  });
});

describe('Select from a chip', () => {
  const chip = (name: string) => screen.getByRole('button', { name });

  it('names the chip by its label and value, and hides the label', () => {
    render(<Example chipIcon={Tag} />);

    expect(chip('Ví Tiền mặt')).toBe(trigger());
    expect(classes(trigger())).toEqual(
      expect.arrayContaining(['min-h-7.5', 'rounded-icon-sm', 'bg-surface-2']),
    );
    expect(classes(screen.getByText('Ví'))).toContain('sr-only');
  });

  it('warns while nothing is chosen', () => {
    render(<Example chipIcon={Tag} defaultValue={undefined} />);

    expect(trigger().textContent).toBe('Chọn…');
    expect(classes(trigger())).toContain('bg-warning-soft');
  });

  it('picks from its list and takes the focus back', async () => {
    const onValueChange = vi.fn();
    render(<Example chipIcon={Tag} onValueChange={onValueChange} />);
    await userEvent.click(trigger());

    await userEvent.click(option(/MoMo/));

    expect(onValueChange.mock.calls).toEqual([['momo']]);
    await closedOnTrigger();
    expect(trigger().textContent).toBe('MoMo');
  });

  it('opens by ArrowDown and closes with Escape', async () => {
    render(<Example chipIcon={Tag} />);
    await openByKey('{ArrowDown}');
    expect(list()).toBeDefined();

    await userEvent.keyboard('{Escape}');

    await closedOnTrigger();
  });

  it('keeps the action row, and opens a sheet below 768px', async () => {
    vi.stubGlobal('innerWidth', 390);
    const own = { label: 'Tạo ví mới', onSelect: vi.fn() };
    render(<Example chipIcon={Tag} action={own} />);
    await userEvent.click(trigger());

    expect(screen.getByRole('dialog', { name: 'Ví' })).toBeDefined();
    await userEvent.click(option(/Tạo ví mới/));

    expect(own.onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
