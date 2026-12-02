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
import { RedesignScope } from './redesign-scope.js';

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
const scrim = () => document.querySelector('.bg-scrim')!;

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

    await userEvent.click(scrim());

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores a click outside when it is a confirmation', async () => {
    render(<Example alert />);
    await userEvent.click(trigger());

    await userEvent.click(scrim());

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

  it('draws the F05 panel over the scrim', async () => {
    render(<Example alert />);
    await userEvent.click(trigger());

    expect(classes(screen.getByRole('alertdialog'))).toEqual(
      expect.arrayContaining([
        'bg-card',
        'rounded-2xl',
        'shadow-legacy-overlay',
      ]),
    );
    expect(classes(scrim())).toContain('fixed');
    expect(classes(screen.getByTestId('icon'))).toEqual(
      expect.arrayContaining(['size-16', 'bg-danger-bg', 'text-danger-fg']),
    );
    expect(screen.getByTestId('icon').getAttribute('aria-hidden')).toBe('true');
  });

  it('has a 44px touch target for the close button on mobile', async () => {
    render(<Example />);
    await userEvent.click(trigger());

    expect(
      screen.getByRole('button', { name: 'Đóng' }).className.split(' '),
    ).toContain('max-lg:size-11');
  });
});

describe('Dialog looks', () => {
  async function open(scoped: boolean) {
    const dialog = <Example alert />;
    render(scoped ? <RedesignScope>{dialog}</RedesignScope> : dialog);
    await userEvent.click(screen.getByRole('button', { name: 'Xóa' }));
    const panel = screen.getByRole('alertdialog');
    return {
      panel,
      title: screen.getByRole('heading'),
      text: screen.getByText('Bạn có 8 giây để hoàn tác.'),
      icon: screen.getByTestId('icon'),
      actions: screen.getByRole('button', { name: 'Xóa giao dịch' })
        .parentElement!,
    };
  }

  it('keeps the old classes outside the redesign', async () => {
    const parts = await open(false);

    expect(parts.panel.className).toBe(
      'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(400px,calc(100%-2rem))] flex-col items-center gap-3.5 overflow-y-auto rounded-2xl bg-card px-7 pt-8 pb-6 text-center shadow-legacy-overlay outline-hidden',
    );
    expect(parts.title.className).toBe(
      'text-[22px] leading-7 font-bold tracking-[-0.02em]',
    );
    expect(parts.text.className).toBe('text-legacy-body text-ink-600');
    expect(parts.icon.className).toBe(
      'flex size-16 shrink-0 items-center justify-center rounded-full bg-danger-bg text-danger-fg [&_svg]:size-7',
    );
    expect(parts.actions.className).toBe(
      'flex w-full flex-col gap-2 pt-2.5 *:h-13 *:text-legacy-body *:font-bold',
    );
    expect(document.querySelector('.bg-scrim')).not.toBeNull();
  });

  it('is a 420px card on the backdrop in the redesign', async () => {
    const parts = await open(true);

    expect(classes(parts.panel)).toEqual(
      expect.arrayContaining([
        'w-[min(420px,calc(100%-3rem))]',
        'rounded-card',
        'border-border',
        'bg-surface',
        'shadow-overlay',
        'dark:bg-surface-2',
      ]),
    );
    expect(classes(parts.title)).toContain('text-[18px]');
    expect(classes(parts.text)).toContain('text-text-2');
    expect(classes(parts.icon)).toEqual(
      expect.arrayContaining(['size-11', 'bg-danger-soft', 'text-danger']),
    );
    expect(classes(parts.actions)).toEqual(
      expect.arrayContaining(['justify-end', '*:h-9.5']),
    );
    expect(document.querySelector('.bg-backdrop')).not.toBeNull();
    expect(document.querySelector('.bg-scrim')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Hủy');
  });

  it('draws a neutral icon, a divided footer, and a 32px close button', () => {
    render(
      <RedesignScope>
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
        </Dialog>
      </RedesignScope>,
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
    expect(classes(screen.getByRole('button', { name: 'Đóng' }))).toEqual(
      expect.arrayContaining(['size-8', 'max-md:after:-inset-1.75']),
    );
  });
});
