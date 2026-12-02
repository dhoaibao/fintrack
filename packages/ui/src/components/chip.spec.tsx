import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from './chip.js';
import { RedesignScope } from './redesign-scope.js';

describe('Chip', () => {
  it.each([
    [false, 'bg-ink-100'],
    [true, 'bg-ink-900'],
  ])('reports selected=%s as its pressed state', (selected, fill) => {
    render(<Chip selected={selected}>Ăn uống</Chip>);
    const chip = screen.getByRole('button', { pressed: selected });

    expect(chip.getAttribute('type')).toBe('button');
    expect(chip.className.split(' ')).toContain(fill);
  });

  it('shows a count, including zero', () => {
    render(<Chip count={0}>Đi lại</Chip>);

    expect(screen.getByRole('button').textContent).toBe('Đi lại0');
    expect(screen.getByRole('button').className.split(' ')).toContain('pr-2');
  });

  it('has equal side padding without a count', () => {
    render(<Chip>Đi lại</Chip>);

    expect(screen.getByRole('button').className.split(' ')).toContain('px-4');
    expect(screen.getByRole('button').querySelector('span')).toBeNull();
  });

  it('calls onClick', async () => {
    const onClick = vi.fn();
    render(<Chip onClick={onClick}>Đi lại</Chip>);

    await userEvent.click(screen.getByRole('button'));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('uses a 44px touch target on mobile', () => {
    render(<Chip>Ăn uống</Chip>);

    expect(screen.getByRole('button').className.split(' ')).toEqual(
      expect.arrayContaining(['h-11', 'lg:h-10']),
    );
  });

  it('keeps the old count badge outside the redesign scope', () => {
    render(
      <Chip selected count={7}>
        Ăn uống
      </Chip>,
    );

    expect(screen.getByRole('button').querySelector('span')!.className).toBe(
      'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-[7px] text-caption font-bold bg-ink-700 text-card',
    );
  });

  it('keeps its old classes outside the redesign scope', () => {
    render(<Chip selected>Ăn uống</Chip>);

    expect(screen.getByRole('button').className).toBe(
      'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 lg:h-10 px-4 bg-ink-900 text-card',
    );
  });
});

describe('Chip in the redesign', () => {
  const chip = (selected: boolean) => {
    render(
      <RedesignScope>
        <Chip selected={selected}>Ăn uống</Chip>
      </RedesignScope>,
    );
    return screen.getByRole('button', { pressed: selected });
  };

  it('is 30px with a stroke, and 44px to touch on a phone', () => {
    expect(chip(false).className.split(' ')).toEqual(
      expect.arrayContaining([
        'h-7.5',
        'border-border',
        'bg-surface',
        'text-text-2',
        // 30px and 7px of reach inside a 1px stroke on each side.
        'max-md:after:-inset-y-2',
      ]),
    );
  });

  it('takes the primary tint when pressed', () => {
    expect(chip(true).className.split(' ')).toEqual(
      expect.arrayContaining([
        'border-primary',
        'bg-primary-soft',
        'text-primary',
        'dark:text-primary-hover',
      ]),
    );
  });

  it.each([
    [true, ['bg-primary', 'text-on-primary']],
    [false, ['bg-surface-2', 'text-text-muted']],
  ])('draws an 18px count when selected is %s', (selected, tint) => {
    render(
      <RedesignScope>
        <Chip selected={selected} count={7}>
          Ăn uống
        </Chip>
      </RedesignScope>,
    );
    const button = screen.getByRole('button');

    expect(button.className.split(' ')).toContain('pr-2');
    expect(button.querySelector('span')!.className.split(' ')).toEqual(
      expect.arrayContaining(['h-4.5', 'text-overline', ...tint]),
    );
  });
});
