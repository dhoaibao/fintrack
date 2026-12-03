import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button.js';
import {
  Dialog,
  DialogActions,
  DialogCancel,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  DialogTrigger,
} from './dialog.js';

const classes = (element: Element) => element.className.split(' ');

function Example({
  alert,
  onConfirm,
}: {
  alert?: boolean;
  onConfirm?: () => void;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Xóa</Button>
      </DialogTrigger>
      <DialogContent alert={alert}>
        <DialogIcon data-testid="icon">!</DialogIcon>
        <DialogTitle>Xóa 2 giao dịch?</DialogTitle>
        <DialogDescription>Bạn có 8 giây để hoàn tác.</DialogDescription>
        {alert ? null : <DialogCloseButton />}
        <DialogActions>
          <Button variant="danger-solid" onClick={onConfirm}>
            Xóa giao dịch
          </Button>
          <DialogCancel asChild>
            <Button variant="secondary">Hủy</Button>
          </DialogCancel>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Xóa' });
const backdrop = () => document.querySelector('.bg-backdrop')!;

describe('Dialog', () => {
  it('opens as a dialog named by its title and described', async () => {
    render(<Example />);
    expect(screen.queryByRole('dialog')).toBeNull();

    await userEvent.click(trigger());

    const dialog = screen.getByRole('dialog', { name: 'Xóa 2 giao dịch?' });
    const describedBy = dialog.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Bạn có 8 giây để hoàn tác.',
    );
  });

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    [
      'the Đóng button',
      () => userEvent.click(screen.getByRole('button', { name: 'Đóng' })),
    ],
  ])('closes with %s and returns focus', async (_way, close) => {
    render(<Example />);
    await userEvent.click(trigger());

    await close();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on a click outside', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    await userEvent.click(backdrop());

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores a click outside when it is a confirmation', async () => {
    render(<Example alert />);
    await userEvent.click(trigger());

    await userEvent.click(backdrop());

    expect(
      screen.getByRole('alertdialog', { name: 'Xóa 2 giao dịch?' }),
    ).toBeDefined();
  });

  it('starts a confirmation on cancel, so Enter does not confirm', async () => {
    const onConfirm = vi.fn();
    render(<Example alert onConfirm={onConfirm} />);
    await userEvent.click(trigger());
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Hủy' }),
    );

    await userEvent.keyboard('{Enter}');

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('keeps focus inside a confirmation whose cancel is disabled', async () => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Xóa</Button>
        </DialogTrigger>
        <DialogContent alert aria-describedby={undefined}>
          <DialogTitle>Đang xóa ví</DialogTitle>
          <Button variant="danger-solid">Xóa ví</Button>
          <DialogCancel disabled>Hủy</DialogCancel>
        </DialogContent>
      </Dialog>,
    );

    await userEvent.click(trigger());

    expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
    await userEvent.tab();
    expect(
      screen.getByRole('alertdialog').contains(document.activeElement),
    ).toBe(true);
  });

  it('focuses the panel of a confirmation that has no cancel', async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent alert aria-describedby={undefined}>
          <DialogTitle>Xóa ví?</DialogTitle>
          <Button variant="danger-solid">Xóa ví</Button>
        </DialogContent>
      </Dialog>,
    );

    expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
  });

  it('closes a confirmation with Escape', async () => {
    render(<Example alert />);
    await userEvent.click(trigger());

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('is a 420px card on the backdrop', async () => {
    render(<Example alert />);
    await userEvent.click(trigger());
    const icon = screen.getByTestId('icon');

    expect(classes(screen.getByRole('alertdialog'))).toEqual(
      expect.arrayContaining([
        'w-[min(420px,calc(100%-3rem))]',
        'rounded-card',
        'border-border',
        'bg-surface',
        'shadow-overlay',
        'dark:bg-surface-2',
      ]),
    );
    expect(classes(screen.getByRole('heading'))).toContain('text-[18px]');
    expect(classes(screen.getByText('Bạn có 8 giây để hoàn tác.'))).toContain(
      'text-text-2',
    );
    expect(classes(icon)).toEqual(
      expect.arrayContaining(['size-11', 'bg-danger-soft', 'text-danger']),
    );
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(
      classes(
        screen.getByRole('button', { name: 'Xóa giao dịch' }).parentElement!,
      ),
    ).toEqual(expect.arrayContaining(['justify-end', '*:h-9.5']));
    expect(classes(backdrop())).toContain('fixed');
  });

  it('draws a neutral icon, a divided footer, and a 32px close button', () => {
    render(
      <Dialog defaultOpen>
        <DialogContent aria-describedby={undefined}>
          <DialogIcon tone="neutral" data-testid="icon">
            !
          </DialogIcon>
          <DialogTitle>Thêm ví</DialogTitle>
          <DialogCloseButton />
          <DialogActions divided>
            <Button>Lưu</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>,
    );

    expect(classes(screen.getByTestId('icon'))).toEqual(
      expect.arrayContaining([
        'bg-surface-2',
        'text-text-2',
        'dark:bg-surface-3',
      ]),
    );
    expect(
      classes(screen.getByRole('button', { name: 'Lưu' }).parentElement!),
    ).toContain('border-t');
    // 32px, and 44px to touch on a phone.
    expect(classes(screen.getByRole('button', { name: 'Đóng' }))).toEqual(
      expect.arrayContaining(['size-8', 'max-md:after:-inset-1.75']),
    );
  });
});
