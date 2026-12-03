import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from './chip.js';

const classes = (element: Element) => element.className.split(' ');

describe('Chip', () => {
  it.each([
    [false, ['border-border', 'bg-surface', 'text-text-2']],
    [
      true,
      [
        'border-primary',
        'bg-primary-soft',
        'text-primary',
        'dark:text-primary-hover',
      ],
    ],
  ])('reports selected=%s as its pressed state', (selected, look) => {
    render(<Chip selected={selected}>Ăn uống</Chip>);
    const chip = screen.getByRole('button', { pressed: selected });

    expect(chip.getAttribute('type')).toBe('button');
    expect(classes(chip)).toEqual(expect.arrayContaining(look));
  });

  it('is 30px with a stroke, and 44px to touch on a phone', () => {
    render(<Chip>Ăn uống</Chip>);

    expect(classes(screen.getByRole('button'))).toEqual(
      expect.arrayContaining([
        'h-7.5',
        'border',
        // 30px and 7px of reach inside a 1px stroke on each side.
        'max-md:after:-inset-y-2',
      ]),
    );
  });

  it('shows a count, including zero', () => {
    render(<Chip count={0}>Đi lại</Chip>);

    expect(screen.getByRole('button').textContent).toBe('Đi lại0');
    expect(classes(screen.getByRole('button'))).toContain('pr-2');
  });

  it.each([
    [true, ['bg-primary', 'text-on-primary']],
    [false, ['bg-surface-2', 'text-text-muted']],
  ])('draws an 18px count when selected is %s', (selected, tint) => {
    render(
      <Chip selected={selected} count={7}>
        Ăn uống
      </Chip>,
    );

    expect(classes(screen.getByRole('button').querySelector('span')!)).toEqual(
      expect.arrayContaining(['h-4.5', 'text-overline', ...tint]),
    );
  });

  it('has equal side padding without a count', () => {
    render(<Chip>Đi lại</Chip>);

    expect(classes(screen.getByRole('button'))).toContain('px-3');
    expect(classes(screen.getByRole('button'))).not.toContain('pr-2');
    expect(screen.getByRole('button').querySelector('span')).toBeNull();
  });

  it('calls onClick', async () => {
    const onClick = vi.fn();
    render(<Chip onClick={onClick}>Đi lại</Chip>);

    await userEvent.click(screen.getByRole('button'));

    expect(onClick).toHaveBeenCalledOnce();
  });
});
