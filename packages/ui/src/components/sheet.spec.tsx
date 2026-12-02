import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Button } from './button.js';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet.js';

const classes = (element: Element) => element.className.split(' ');

function Example() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button>Sửa</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Sửa giao dịch</SheetTitle>
        </SheetHeader>
        <SheetDescription>Lẩu với team · phần của tôi</SheetDescription>
      </SheetContent>
    </Sheet>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Sửa' });
const open = () => userEvent.click(trigger());

describe('Sheet', () => {
  it('opens as a dialog named by its title and described', async () => {
    render(<Example />);
    expect(screen.queryByRole('dialog')).toBeNull();

    await open();

    const sheet = screen.getByRole('dialog', { name: 'Sửa giao dịch' });
    const describedBy = sheet.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Lẩu với team · phần của tôi',
    );
  });

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    [
      'the Đóng button',
      () => userEvent.click(screen.getByRole('button', { name: 'Đóng' })),
    ],
    [
      'a click outside',
      () => userEvent.click(document.querySelector('.bg-scrim')!),
    ],
  ])('closes with %s and returns focus', async (_way, close) => {
    render(<Example />);
    await open();

    await close();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('sits on the bottom edge with a decorative handle', async () => {
    render(<Example />);
    await open();
    const sheet = screen.getByRole('dialog');
    const handle = sheet.firstElementChild!;

    expect(classes(sheet)).toEqual(
      expect.arrayContaining([
        'fixed',
        'bottom-0',
        'rounded-t-2xl',
        'bg-card',
        'shadow-legacy-overlay',
      ]),
    );
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(classes(handle)).toEqual(
      expect.arrayContaining(['w-10', 'bg-ink-300']),
    );
  });

  it('closes from a secondary round button', async () => {
    render(<Example />);
    await open();

    expect(classes(screen.getByRole('button', { name: 'Đóng' }))).toEqual(
      expect.arrayContaining(['bg-secondary', 'size-9', 'rounded-full']),
    );
  });
});
