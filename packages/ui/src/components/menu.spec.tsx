import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './button.js';
import { Dialog, DialogContent, DialogTitle } from './dialog.js';
import { Menu, type MenuItem } from './menu.js';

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
