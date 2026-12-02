import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

// F02: sizes at C-Controls.dc.html:45-47 and 191-194, states at 166-181.
export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40',
  {
    variants: {
      variant: {
        primary:
          'bg-brand-600 text-primary-foreground not-disabled:hover:bg-brand-700 not-disabled:active:bg-brand-800',
        dark: 'bg-ink-900 text-card not-disabled:hover:bg-ink-800 not-disabled:active:bg-ink-700',
        soft: 'bg-brand-100 text-brand-700 not-disabled:hover:bg-brand-200 not-disabled:active:bg-brand-300',
        secondary:
          'bg-secondary text-secondary-foreground not-disabled:hover:bg-ink-300 not-disabled:active:bg-ink-400',
        ghost:
          'bg-transparent text-ink-700 not-disabled:hover:bg-ink-100 not-disabled:active:bg-ink-200',
        danger:
          'bg-danger-bg text-danger-fg not-disabled:hover:bg-danger-bg-hover not-disabled:active:bg-danger-border',
        // The confirm button of the F05 dialog, C-Feedback.dc.html:81.
        'danger-solid':
          'bg-danger-solid text-card not-disabled:hover:bg-danger-fg not-disabled:active:bg-danger-fg',
      },
      size: {
        sm: 'h-9 px-4 text-small',
        // 22px side padding: C-Controls.dc.html:46.
        md: 'h-12 px-[22px] text-body-sm',
        lg: 'h-14 px-7 text-legacy-body',
        'icon-sm': 'size-9 [&_svg]:size-4.5',
        icon: 'size-12 [&_svg]:size-5',
        'icon-lg': 'size-14 [&_svg]:size-6',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

const primary = 'border-primary bg-primary text-on-primary';
const secondary = 'border-border bg-surface text-text';

// The same names in the redesign (docs/DESIGN.md, "Buttons"). It draws no dark
// and no tinted button, so those two names take its primary and secondary one.
const redesignButtonVariants = cva(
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
  const variants = useRedesign() ? redesignButtonVariants : buttonVariants;

  return (
    <button
      type={type}
      className={cn(variants({ variant, size }), className)}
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
