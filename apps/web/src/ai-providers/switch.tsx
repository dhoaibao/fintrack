import { cn } from '@fintrack/ui';
import type { ReactNode } from 'react';

/** Sizes of S-AI-Desktop.dc.html:43; the off color of C-Controls. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** The accessible name, when no text stands beside the switch. */
  label?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full text-body-sm font-semibold outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-block h-[26px] w-11 rounded-full',
          checked ? 'bg-brand-600' : 'bg-ink-300',
        )}
      >
        <span
          className={cn(
            // The knob's shadow is the one of the canvas.
            'absolute top-[3px] left-[3px] size-5 rounded-full bg-card shadow-[0_1px_2px_rgb(15_23_42/0.2)] transition-transform motion-reduce:transition-none',
            checked && 'translate-x-[18px]',
          )}
        />
      </span>
      {children}
    </button>
  );
}
