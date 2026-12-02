import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

export type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** The accessible name, when no text stands beside the switch. */
  label?: string;
  children?: ReactNode;
  className?: string;
};

// Sizes of the old screens: S-AI-Desktop.dc.html:43; the off color of
// C-Controls.
const LEGACY_LOOK = {
  button:
    'inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full text-body-sm font-semibold outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40',
  track: 'relative inline-block h-[26px] w-11 rounded-full',
  on: 'bg-brand-600',
  off: 'bg-ink-300',
  knob: 'absolute top-[3px] left-[3px] size-5 rounded-full bg-card shadow-legacy-knob transition-transform motion-reduce:transition-none',
  moved: 'translate-x-[18px]',
};

// The switch of the redesign (docs/DESIGN.md, "Switch"), with a touch area of
// 44px on a phone.
const REDESIGN_LOOK: typeof LEGACY_LOOK = {
  button:
    'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full text-small leading-[19px] font-medium text-text-2 outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 max-md:relative max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-3',
  track: 'relative inline-block h-5 w-9 flex-none rounded-full',
  on: 'bg-primary',
  off: 'bg-border-strong',
  knob: 'absolute top-0.5 left-0.5 size-4 rounded-full bg-knob shadow-knob transition-transform motion-reduce:transition-none',
  moved: 'translate-x-4',
};

export function Switch({
  checked,
  onChange,
  disabled,
  label,
  children,
  className,
}: SwitchProps) {
  const look = useRedesign() ? REDESIGN_LOOK : LEGACY_LOOK;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(look.button, className)}
    >
      <span
        aria-hidden="true"
        className={cn(look.track, checked ? look.on : look.off)}
      >
        <span className={cn(look.knob, checked && look.moved)} />
      </span>
      {children}
    </button>
  );
}
