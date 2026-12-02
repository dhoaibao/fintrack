import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button, buttonVariants, type ButtonProps } from './button.js';
import { RedesignScope } from './redesign-scope.js';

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

  it('keeps its older classes outside the redesign scope', () => {
    render(<Button>Lưu</Button>);

    expect(screen.getByRole('button').className).toBe(
      'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 bg-brand-600 text-primary-foreground not-disabled:hover:bg-brand-700 not-disabled:active:bg-brand-800 h-12 px-[22px] text-body-sm',
    );
  });
});

describe('Button in the redesign scope', () => {
  const draw = (props: ButtonProps) => {
    render(
      <RedesignScope>
        <Button {...props}>Lưu</Button>
      </RedesignScope>,
    );
    return classes(screen.getByRole('button'));
  };

  it.each([
    ['sm', 'h-8.5', 'text-small'],
    ['md', 'h-9.5', 'text-small'],
    ['lg', 'h-11', 'text-body'],
    ['icon-sm', 'size-8', '[&_svg]:size-[17px]'],
    ['icon', 'size-9.5', '[&_svg]:size-[17px]'],
    ['icon-lg', 'size-11', '[&_svg]:size-5'],
  ] as const)('sizes %s as %s with %s', (size, box, content) => {
    expect(draw({ size })).toEqual(
      expect.arrayContaining([box, content, 'rounded-control']),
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
    const drawn = draw({ variant });

    expect(drawn).toEqual(
      expect.arrayContaining([fill, other, 'focus-visible:shadow-halo-button']),
    );
    expect(drawn).not.toContain('rounded-full');
  });
});
