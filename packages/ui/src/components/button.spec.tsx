import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button, buttonVariants } from './button.js';

const classes = (element: Element) => element.className.split(' ');

describe('Button', () => {
  it('is a primary 38px button that does not submit forms', () => {
    render(<Button>Lưu</Button>);
    const button = screen.getByRole('button', { name: 'Lưu' });

    expect(button.getAttribute('type')).toBe('button');
    expect(classes(button)).toEqual(
      expect.arrayContaining(['bg-primary', 'h-9.5', 'text-small']),
    );
  });

  it.each([
    ['primary', 'bg-primary', 'text-on-primary'],
    ['dark', 'bg-primary', 'text-on-primary'],
    ['secondary', 'bg-surface', 'border-border'],
    ['soft', 'bg-surface', 'border-border'],
    ['ghost', 'bg-transparent', 'text-text-2'],
    ['danger', 'bg-danger-soft', 'text-danger'],
    ['danger-solid', 'bg-danger-strong', 'text-on-danger'],
  ] as const)('fills the %s variant with %s and %s', (variant, fill, other) => {
    render(<Button variant={variant}>Lưu</Button>);
    const drawn = classes(screen.getByRole('button'));

    expect(drawn).toEqual(
      expect.arrayContaining([fill, other, 'focus-visible:shadow-halo-button']),
    );
    expect(drawn).not.toContain('rounded-full');
  });

  it.each([
    ['sm', 'h-8.5', 'text-small'],
    ['md', 'h-9.5', 'text-small'],
    ['lg', 'h-11', 'text-body'],
    ['icon-sm', 'size-8', '[&_svg]:size-[17px]'],
    ['icon', 'size-9.5', '[&_svg]:size-[17px]'],
    ['icon-lg', 'size-11', '[&_svg]:size-5'],
  ] as const)('sizes %s as %s with %s', (size, box, content) => {
    render(<Button size={size}>Lưu</Button>);

    expect(classes(screen.getByRole('button'))).toEqual(
      expect.arrayContaining([box, content, 'rounded-control']),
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
    expect(
      buttonVariants({ variant: 'secondary', size: 'sm' }).split(' '),
    ).toEqual(
      expect.arrayContaining(['bg-surface', 'h-8.5', 'rounded-control']),
    );
  });
});
