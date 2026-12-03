import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

const primary = 'border-primary bg-primary text-on-primary';
const secondary = 'border-border bg-surface text-text';

// docs/DESIGN.md, "Buttons". The design draws no dark and no tinted button, so
// those two names take its primary and secondary one.
export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 not-disabled:hover:brightness-[0.94] dark:not-disabled:hover:brightness-[1.08]',
  {
    variants: {
      variant: {
        primary,
        dark: primary,
        soft: secondary,
        secondary,
        ghost:
          'border-transparent bg-transparent text-text-2 not-disabled:hover:bg-surface-2',
        danger: 'border-transparent bg-danger-soft text-danger',
        'danger-solid': 'border-transparent bg-danger-strong text-on-danger',
      },
      size: {
        sm: 'h-8.5 px-3.5 text-small',
        md: 'h-9.5 px-3.5 text-small',
        // The size of a main action on a phone.
        lg: 'h-11 px-4.5 text-body',
        'icon-sm': 'size-8 [&_svg]:size-[17px]',
        icon: 'size-9.5 [&_svg]:size-[17px]',
        'icon-lg': 'size-11 [&_svg]:size-5',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Shows a spinner and blocks the button. */
    loading?: boolean;
  };

export function Button({
  variant,
  size,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const iconOnly = size?.startsWith('icon') ?? false;

  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <LoaderCircle
          aria-hidden="true"
          className="size-4 animate-button-spin"
          strokeWidth={2.4}
        />
      ) : null}
      {/* An icon button has no room for both the icon and the spinner. */}
      {loading && iconOnly ? null : children}
    </button>
  );
}
