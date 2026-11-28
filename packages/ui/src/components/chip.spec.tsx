import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from './chip.js';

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
});
