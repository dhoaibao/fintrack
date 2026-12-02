import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button, buttonVariants } from './button.js';

const classes = (element: Element) => element.className.split(' ');

describe('Button', () => {
  it('is a primary 48px button that does not submit forms', () => {
    render(<Button>Lưu</Button>);
    const button = screen.getByRole('button', { name: 'Lưu' });

    expect(button.getAttribute('type')).toBe('button');
    expect(classes(button)).toEqual(
      expect.arrayContaining(['bg-brand-600', 'h-12', 'text-body-sm']),
    );
  });

  it.each([
    ['primary', 'bg-brand-600'],
    ['dark', 'bg-ink-900'],
    ['soft', 'bg-brand-100'],
    ['secondary', 'bg-secondary'],
    ['ghost', 'bg-transparent'],
    ['danger', 'bg-danger-bg'],
    ['danger-solid', 'bg-danger-solid'],
  ] as const)('fills the %s variant with %s', (variant, fill) => {
    render(<Button variant={variant}>Lưu</Button>);

    expect(classes(screen.getByRole('button'))).toContain(fill);
  });

  it.each([
    ['sm', 'h-9', 'text-small'],
    ['md', 'h-12', 'text-body-sm'],
    ['lg', 'h-14', 'text-legacy-body'],
  ] as const)('sizes %s as %s with %s', (size, height, text) => {
    render(<Button size={size}>Lưu</Button>);

    expect(classes(screen.getByRole('button'))).toEqual(
      expect.arrayContaining([height, text]),
    );
  });

  it('calls onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Lưu</Button>);

    await userEvent.click(screen.getByRole('button'));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ignores clicks while loading and says it is busy', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Đang lưu
      </Button>,
    );
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Đang lưu',
    });

    await userEvent.click(button);

    expect(onClick).not.toHaveBeenCalled();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.querySelector('svg.animate-button-spin')).not.toBeNull();
  });

  it('swaps the icon for the spinner in a loading icon button', () => {
    render(
      <Button size="icon" loading aria-label="Thêm">
        <Plus />
      </Button>,
    );

    expect(screen.getByRole('button').querySelectorAll('svg')).toHaveLength(1);
  });

  it('styles another element through buttonVariants', () => {
    expect(buttonVariants({ variant: 'soft', size: 'sm' }).split(' ')).toEqual(
      expect.arrayContaining(['bg-brand-100', 'h-9', 'rounded-full']),
    );
  });
});
