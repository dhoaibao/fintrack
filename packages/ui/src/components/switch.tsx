import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** The accessible name, when no text stands beside the switch. */
  label?: string;
  children?: ReactNode;
  className?: string;
};

// docs/DESIGN.md, "Switch", with a touch area of 44px on a phone.
export function Switch({
  checked,
  onChange,
  disabled,
  label,
  children,
  className,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full text-small leading-[19px] font-medium text-text-2 outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 max-md:relative max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-3',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-block h-5 w-9 flex-none rounded-full',
          checked ? 'bg-primary' : 'bg-border-strong',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-4 rounded-full bg-knob shadow-knob transition-transform motion-reduce:transition-none',
            checked && 'translate-x-4',
          )}
        />
      </span>
      {children}
    </button>
  );
}
