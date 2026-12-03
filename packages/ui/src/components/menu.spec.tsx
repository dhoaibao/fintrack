import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './button.js';
import { Dialog, DialogContent, DialogTitle } from './dialog.js';
import { Menu, type MenuItem } from './menu.js';
import { SegmentedControl } from './segmented-control.js';

const run = vi.fn<(key: string) => void>();

const item = (
  key: string,
  label: string,
  more?: Partial<MenuItem>,
): MenuItem => ({ key, label, onSelect: () => run(key), ...more });

const items: MenuItem[] = [
  item('edit', 'Sửa', { shortcut: 'E', icon: <svg /> }),
  item('copy', 'Nhân bản', { disabled: true }),
  item('move', 'Đổi danh mục'),
  item('delete', 'Xóa giao dịch', {
    shortcut: 'Del',
    danger: true,
    separatorBefore: true,
    icon: <svg />,
  }),
];

function Example({ list = items }: { list?: MenuItem[] }) {
  return (
    <Menu
      trigger={<Button aria-label="Thêm thao tác">⋯</Button>}
      label="Thao tác"
      items={list}
    />
  );
}

/** A menu whose first action opens a dialog. */
function Opener() {
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Example
        list={[item('delete', 'Xóa', { onSelect: () => setAsking(true) })]}
      />
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Xóa giao dịch?</DialogTitle>
          <Button>Đồng ý</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

const classes = (element: Element) => element.className.split(' ');
const trigger = () =>
  document.querySelector<HTMLButtonElement>('[aria-label="Thêm thao tác"]')!;
const menu = () => screen.getByRole('menu', { name: 'Thao tác' });
const row = (name: RegExp) => screen.getByRole('menuitem', { name });
const button = (name: string) => screen.getByRole('button', { name });
const focused = () => document.activeElement;

async function openByKey(key = '{Enter}') {
  trigger().focus();
  await userEvent.keyboard(key);
}

const onTrigger = () => waitFor(() => expect(focused()).toBe(trigger()));

afterEach(() => {
  vi.unstubAllGlobals();
  run.mockReset();
});

describe('Menu by keyboard', () => {
  it.each(['{Enter}', ' ', '{ArrowDown}'])(
    'opens with "%s" on its first item',
    async (key) => {
      render(<Example />);

      await openByKey(key);

      expect(menu()).toBeTruthy();
      await waitFor(() => expect(focused()).toBe(row(/^Sửa/)));
    },
  );

  it('moves by arrows past a disabled item, and to both ends', async () => {
    render(<Example />);
    await openByKey();

    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(focused()).toBe(row(/^Đổi/)));
    await userEvent.keyboard('{ArrowUp}');
    await waitFor(() => expect(focused()).toBe(row(/^Sửa/)));
    await userEvent.keyboard('{End}');
    await waitFor(() => expect(focused()).toBe(row(/^Xóa/)));
    await userEvent.keyboard('{Home}');
    await waitFor(() => expect(focused()).toBe(row(/^Sửa/)));
  });

  it('finds an item by typing its label', async () => {
    render(<Example />);
    await openByKey();

    await userEvent.keyboard('x');

    await waitFor(() => expect(focused()).toBe(row(/^Xóa/)));
  });

  it('runs an item once on Enter, closes, and returns the focus', async () => {
    render(<Example />);
    await openByKey();

    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(focused()).toBe(row(/^Đổi/)));
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(run.mock.calls).toEqual([['move']]));
    expect(screen.queryByRole('menu')).toBeNull();
    await onTrigger();
  });

  it('closes on Escape, runs nothing, and returns the focus', async () => {
    render(<Example />);
    await openByKey();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).toBeNull();
    await onTrigger();
    expect(run).not.toHaveBeenCalled();
  });

  it('leaves the focus in a dialog that an item opens', async () => {
    render(<Opener />);
    await openByKey();

    await userEvent.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog', {
      name: 'Xóa giao dịch?',
    });
    await waitFor(() => expect(dialog.contains(focused())).toBe(true));
  });
});

describe('Menu from 768px', () => {
  it.each([
    [undefined, 'end'],
    ['start', 'start'],
  ] as const)(
    'lines up by align=%s with the %s of its trigger',
    async (align, side) => {
      render(
        <Menu
          trigger={<Button aria-label="Thêm thao tác">⋯</Button>}
          label="Thao tác"
          items={items}
          align={align}
        />,
      );

      await openByKey();

      expect(menu().getAttribute('data-align')).toBe(side);
    },
  );

  it('floats beside its trigger, with hints, a line, and a danger item', async () => {
    vi.stubGlobal('innerWidth', 768);
    render(<Example />);

    await userEvent.click(trigger());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(classes(menu())).toEqual(
      expect.arrayContaining([
        'rounded-notice',
        'bg-surface',
        'shadow-popover',
        'dark:bg-surface-2',
        'p-1.5',
      ]),
    );
    expect(classes(row(/^Sửa/))).toEqual(
      expect.arrayContaining(['min-h-9', 'rounded-control', 'text-text']),
    );
    expect(row(/^Sửa/).querySelector('kbd')?.textContent).toBe('E');
    expect(classes(row(/^Xóa/))).toContain('text-danger');
    expect(row(/^Nhân bản/).getAttribute('aria-disabled')).toBe('true');
    const line = screen.getByRole('separator');
    expect(line.nextElementSibling).toBe(row(/^Xóa/));
  });

  it('runs a clicked item, and not a disabled one', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    await userEvent.click(row(/^Nhân bản/));
    expect(menu()).toBeTruthy();
    await userEvent.click(row(/^Sửa/));

    await waitFor(() => expect(run.mock.calls).toEqual([['edit']]));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Menu on a phone', () => {
  const sheet = () => screen.getByRole('dialog', { name: 'Thao tác' });

  async function openOnPhone() {
    vi.stubGlobal('innerWidth', 767);
    render(<Example />);
    await userEvent.click(trigger());
  }

  it('opens a sheet of buttons without shortcut hints', async () => {
    await openOnPhone();

    expect(screen.queryByRole('menu')).toBeNull();
    expect(classes(sheet())).toContain('rounded-t-sheet');
    expect(sheet().querySelector('kbd')).toBeNull();
    expect(classes(button('Sửa'))).toEqual(
      expect.arrayContaining(['min-h-13', 'text-[15px]', 'text-text']),
    );
    expect(classes(button('Xóa giao dịch'))).toContain('text-danger');
    expect(
      button('Xóa giao dịch').previousElementSibling?.getAttribute('class'),
    ).toBe('h-px bg-border');
    expect((button('Nhân bản') as HTMLButtonElement).disabled).toBe(true);
    expect(classes(button('Đóng'))).toContain('size-9');
  });

  it('keeps the focus inside', async () => {
    await openOnPhone();
    expect(focused()).toBe(button('Đóng'));

    await userEvent.tab({ shift: true });
    expect(focused()).toBe(button('Xóa giao dịch'));
    await userEvent.tab();
    expect(focused()).toBe(button('Đóng'));
  });

  it('closes on a pick, returns the focus, and then runs it', async () => {
    const seen: (Element | null)[] = [];
    run.mockImplementation(() => seen.push(focused()));
    await openOnPhone();

    await userEvent.click(button('Đổi danh mục'));

    await waitFor(() => expect(run.mock.calls).toEqual([['move']]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).toEqual([trigger()]);
  });

  it('closes by its button without running anything', async () => {
    await openOnPhone();

    await userEvent.click(button('Đóng'));

    expect(screen.queryByRole('dialog')).toBeNull();
    await onTrigger();
    expect(run).not.toHaveBeenCalled();
  });

  it('leaves the focus in a dialog that a pick opens', async () => {
    vi.stubGlobal('innerWidth', 375);
    render(<Opener />);
    await userEvent.click(trigger());

    await userEvent.click(button('Xóa'));

    const dialog = await screen.findByRole('dialog', {
      name: 'Xóa giao dịch?',
    });
    await waitFor(() => expect(dialog.contains(focused())).toBe(true));
    expect(screen.queryByRole('dialog', { name: 'Thao tác' })).toBeNull();
  });
});

/** A menu with a header and a setting above its last action. */
function Account({ before = 'out' }: { before?: string }) {
  const [theme, setTheme] = useState('light');

  return (
    <Menu
      trigger={<Button aria-label="Thêm thao tác">⋯</Button>}
      label="Tài khoản"
      header={<p>minhanh@gmail.com</p>}
      items={[
        item('settings', 'Cài đặt'),
        item('out', 'Đăng xuất', { separatorBefore: true }),
      ]}
      row={{
        label: 'Giao diện',
        before,
        control: (
          <SegmentedControl
            label="Chọn giao diện"
            value={theme}
            onValueChange={setTheme}
            options={[
              { value: 'light', label: 'Sáng' },
              { value: 'dark', label: 'Tối' },
              { value: 'system', label: 'Hệ thống' },
            ]}
          />
        ),
      }}
    />
  );
}

const radio = (name: string) => screen.getByRole('radio', { name });
const chosen = (name: string) => radio(name).getAttribute('aria-checked');
const follows = (first: Node, second: Node) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

describe('Menu with a header and a row from 768px', () => {
  const account = () => screen.getByRole('dialog', { name: 'Tài khoản' });
  const settings = () => button('Cài đặt');
  const signOut = () => button('Đăng xuất');
  const on = (element: () => Element) =>
    waitFor(() => expect(focused()).toBe(element()));

  async function openAccount(before?: string, key?: string) {
    render(<Account before={before} />);
    await openByKey(key);
    await on(settings);
  }

  it.each(['{Enter}', ' '])(
    'opens with "%s" on its first button, as a dialog and not a menu',
    async (key) => {
      await openAccount(undefined, key);

      expect(screen.queryByRole('menu')).toBeNull();
      expect(screen.queryByRole('menuitem')).toBeNull();
      expect(account().contains(radio('Sáng'))).toBe(true);
    },
  );

  it('shows the header over a line, and the row above its item', async () => {
    await openAccount();

    const header = screen.getByText('minhanh@gmail.com');
    const group = screen.getByRole('group', { name: 'Giao diện' });
    const [underHeader, beforeSignOut] = screen.getAllByRole('separator');
    expect(account().contains(header)).toBe(true);
    expect(follows(header, underHeader!)).toBe(true);
    expect(follows(underHeader!, settings())).toBe(true);
    expect(follows(settings(), group)).toBe(true);
    expect(group.nextElementSibling).toBe(beforeSignOut);
    expect(beforeSignOut!.nextElementSibling).toBe(signOut());
  });

  it('puts the row last without an item to stand above', async () => {
    await openAccount('none');

    const group = screen.getByRole('group', { name: 'Giao diện' });
    expect(follows(signOut(), group)).toBe(true);
  });

  it('keeps the look of a menu', async () => {
    await openAccount();

    expect(classes(account())).toEqual(
      expect.arrayContaining([
        'rounded-notice',
        'bg-surface',
        'shadow-popover',
        'dark:bg-surface-2',
        'p-1.5',
        'w-70',
      ]),
    );
    expect(account().getAttribute('data-align')).toBe('end');
    expect(classes(settings())).toEqual(
      expect.arrayContaining([
        'min-h-9',
        'w-full',
        'rounded-control',
        'text-text',
        'focus-visible:shadow-halo-button',
      ]),
    );
  });

  it('moves by Tab through the row, and keeps the focus inside', async () => {
    await openAccount();

    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe(settings());
    await userEvent.tab();
    expect(focused()).toBe(radio('Sáng'));
    await userEvent.tab();
    expect(focused()).toBe(signOut());
    await userEvent.tab();
    expect(focused()).toBe(settings());
    await userEvent.tab({ shift: true });
    expect(focused()).toBe(signOut());
  });

  it('chooses by arrows, Home, End, Space, and Enter, and stays open', async () => {
    await openAccount();
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe(radio('Tối'));
    expect(chosen('Tối')).toBe('true');
    await userEvent.keyboard('{End}');
    expect(chosen('Hệ thống')).toBe('true');
    await userEvent.keyboard('{Home}');
    expect(chosen('Sáng')).toBe('true');
    await userEvent.keyboard('{ArrowUp}');
    expect(chosen('Hệ thống')).toBe('true');
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{Enter}');

    expect(account()).toBeTruthy();
    expect(focused()).toBe(radio('Hệ thống'));
    // Back in, the control is entered at its chosen segment.
    await userEvent.tab({ shift: true });
    expect(focused()).toBe(settings());
    await userEvent.tab();
    expect(focused()).toBe(radio('Hệ thống'));
    expect(run).not.toHaveBeenCalled();
  });

  it('stays open on a click in the row', async () => {
    render(<Account />);
    await userEvent.click(trigger());

    await userEvent.click(radio('Tối'));

    expect(chosen('Tối')).toBe('true');
    expect(account()).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('closes on a pick, returns the focus, and then runs it', async () => {
    const seen: (Element | null)[] = [];
    run.mockImplementation(() => seen.push(focused()));
    await openAccount();

    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(run.mock.calls).toEqual([['settings']]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).toEqual([trigger()]);
  });

  it('closes on Escape from the control and returns the focus', async () => {
    await openAccount();
    await userEvent.tab();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    await onTrigger();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('Menu with a header and a row on a phone', () => {
  const sheet = () => screen.getByRole('dialog', { name: 'Tài khoản' });

  async function openOnPhone() {
    vi.stubGlobal('innerWidth', 375);
    render(<Account />);
    await userEvent.click(trigger());
  }

  it('shows both in the sheet, the row at the height of a row', async () => {
    await openOnPhone();

    const header = screen.getByText('minhanh@gmail.com');
    const group = screen.getByRole('group', { name: 'Giao diện' });
    expect(sheet().contains(header)).toBe(true);
    expect(follows(header, button('Cài đặt'))).toBe(true);
    expect(follows(button('Cài đặt'), group)).toBe(true);
    expect(follows(group, button('Đăng xuất'))).toBe(true);
    expect(classes(group)).toContain('min-h-13');
  });

  it('reaches the control by Tab and chooses without closing', async () => {
    await openOnPhone();

    await userEvent.tab();
    expect(focused()).toBe(button('Cài đặt'));
    await userEvent.tab();
    expect(focused()).toBe(radio('Sáng'));
    await userEvent.keyboard('{ArrowRight}');
    expect(chosen('Tối')).toBe('true');
    await userEvent.tab();
    expect(focused()).toBe(button('Đăng xuất'));
    await userEvent.tab({ shift: true });
    expect(focused()).toBe(radio('Tối'));
    await userEvent.click(radio('Hệ thống'));

    expect(chosen('Hệ thống')).toBe('true');
    expect(sheet()).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });
});
