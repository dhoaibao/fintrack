import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  BottomSheet,
  bottomSheetRow,
  type BottomSheetProps,
} from './bottom-sheet.js';
import { Button } from './button.js';

const classes = (element: Element) => element.className.split(' ');

function Example(props: Partial<BottomSheetProps>) {
  return (
    <>
      <BottomSheet
        trigger={<button type="button">Mở</button>}
        title="Chọn ví"
        footer={<Button size="lg">Thêm ví</Button>}
        {...props}
      >
        <button type="button" className={bottomSheetRow}>
          MoMo
        </button>
      </BottomSheet>
      <button type="button">Ngoài</button>
    </>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const open = () => userEvent.click(button('Mở'));

describe('BottomSheet', () => {
  it('opens from `open` with no trigger, and closes from the keyboard', async () => {
    function Controlled() {
      const [isOpen, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Từ nơi khác
          </button>
          <BottomSheet title="Chọn ví" open={isOpen} onOpenChange={setOpen}>
            MoMo
          </BottomSheet>
        </>
      );
    }
    render(<Controlled />);

    await userEvent.click(button('Từ nơi khác'));
    expect(screen.getByRole('dialog', { name: 'Chọn ví' })).toBeTruthy();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens as a dialog named by its title', async () => {
    render(<Example />);
    expect(screen.queryByRole('dialog')).toBeNull();

    await open();

    const sheet = screen.getByRole('dialog', { name: 'Chọn ví' });
    expect(sheet.hasAttribute('aria-describedby')).toBe(false);
    expect(classes(screen.getByText('Chọn ví'))).toEqual(
      expect.arrayContaining(['text-[17px]', 'leading-6', 'font-bold']),
    );
  });

  it('sits on the bottom edge over the backdrop, with a decorative handle', async () => {
    render(<Example />);
    await open();
    const sheet = screen.getByRole('dialog');
    const handle = sheet.firstElementChild!;

    expect(classes(sheet)).toEqual(
      expect.arrayContaining([
        'bottom-0',
        'rounded-t-sheet',
        'bg-surface',
        'shadow-overlay',
        'dark:bg-surface-2',
        'dark:border-border-strong',
      ]),
    );
    expect(document.querySelector('.bg-backdrop')).not.toBeNull();
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(classes(handle)).toEqual(
      expect.arrayContaining(['h-1', 'w-9', 'bg-border-strong']),
    );
  });

  it('has a 36px close button and 52px rows, in the new look', async () => {
    render(<Example />);
    await open();

    const close = classes(button('Đóng'));
    expect(close).toEqual(
      expect.arrayContaining(['size-9', 'rounded-control', 'bg-surface']),
    );
    expect(close).not.toContain('size-8');
    expect(classes(button('MoMo'))).toContain('min-h-13');
    expect(classes(button('Thêm ví'))).toContain('rounded-control');
  });

  it('draws a head in place of the title row, and stands on bg', async () => {
    render(
      <Example
        head={{ icon: <span>Biểu tượng</span>, line: <span>Dòng phụ</span> }}
        ground="bg"
      />,
    );
    await open();
    const sheet = screen.getByRole('dialog', { name: 'Chọn ví' });

    expect(sheet.textContent).toContain('Biểu tượngChọn víDòng phụ');
    expect(
      document.getElementById(sheet.getAttribute('aria-describedby')!)!
        .textContent,
    ).toBe('Dòng phụ');
    expect(classes(screen.getByText('Chọn ví'))).toContain('text-[18px]');
    expect(classes(sheet)).toEqual(expect.arrayContaining(['bg-bg']));
    expect(classes(sheet)).not.toContain('bg-surface');
    expect(classes(button('Đóng'))).toEqual(
      expect.arrayContaining(['size-8', 'after:-inset-1.5']),
    );
  });

  it('keeps the primary action at the bottom', async () => {
    render(<Example />);
    await open();

    expect(screen.getByRole('dialog').lastElementChild?.textContent).toBe(
      'Thêm ví',
    );
  });

  it('keeps the focus inside', async () => {
    render(<Example />);
    await open();
    const sheet = screen.getByRole('dialog');
    expect(document.activeElement).toBe(button('Đóng'));

    for (const name of ['MoMo', 'Thêm ví', 'Đóng']) {
      await userEvent.tab();
      expect(document.activeElement).toBe(button(name));
    }
    await userEvent.tab({ shift: true });
    expect(sheet.contains(document.activeElement)).toBe(true);
  });

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['the Đóng button', () => userEvent.click(button('Đóng'))],
    [
      'a click on the backdrop',
      () => userEvent.click(document.querySelector('.bg-backdrop')!),
    ],
  ])('closes with %s and returns the focus', async (_way, close) => {
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    await open();

    await close();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Mở'));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('can be open from the start', () => {
    render(<Example defaultOpen />);

    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('leaves the open state to a caller that holds it', async () => {
    const onOpenChange = vi.fn();
    render(<Example open onOpenChange={onOpenChange} />);

    await userEvent.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('lets the caller place the first focus and the returned focus', async () => {
    function Placed() {
      const [shown, setShown] = useState(false);
      const row = useRef<HTMLButtonElement>(null);
      const after = useRef<HTMLButtonElement>(null);

      return (
        <>
          <BottomSheet
            trigger={<button type="button">Mở</button>}
            title="Chọn ví"
            open={shown}
            onOpenChange={setShown}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              row.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              after.current?.focus();
            }}
          >
            <button type="button" ref={row}>
              MoMo
            </button>
          </BottomSheet>
          <button type="button" ref={after}>
            Tiếp
          </button>
        </>
      );
    }
    render(<Placed />);

    await open();
    expect(document.activeElement).toBe(button('MoMo'));

    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(button('Tiếp'));
  });
});
