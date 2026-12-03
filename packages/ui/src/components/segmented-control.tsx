import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '../lib/cn.js';

export type SegmentedOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type SegmentedControlProps = {
  /** The accessible name of the group. */
  label: string;
  options: readonly SegmentedOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Segments of 28px, or of 32px. */
  size?: 'sm' | 'md';
  /** As in a form, the segments share the whole width. */
  stretch?: boolean;
  className?: string;
};

const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

/**
 * One choice among a few, on a track (docs/DESIGN.md, "Segmented control"). It
 * is a radio group: the arrows move to a segment and choose it.
 */
export function SegmentedControl({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  size = 'sm',
  stretch = false,
  className,
}: SegmentedControlProps) {
  const [ownValue, setOwnValue] = useState(defaultValue);
  // A control that its caller lets go of keeps the segment that it showed.
  if (value !== undefined && value !== ownValue) setOwnValue(value);
  const chosen = value ?? ownValue;
  const trackRef = useRef<HTMLDivElement>(null);
  const enabled = options.filter((option) => !option.disabled);
  // The Tab key stops at the chosen segment, or at the first that can be.
  const stop = enabled.find((option) => option.value === chosen) ?? enabled[0];

  function choose(next: string) {
    if (next === chosen) return;
    setOwnValue(next);
    onValueChange?.(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, from: string) {
    const at = enabled.findIndex((option) => option.value === from);
    const step = STEPS[event.key];
    const next =
      event.key === 'Home'
        ? enabled[0]
        : event.key === 'End'
          ? enabled.at(-1)
          : step === undefined
            ? undefined
            : enabled[(at + step + enabled.length) % enabled.length];
    if (!next) return;

    event.preventDefault();
    const radios =
      trackRef.current?.querySelectorAll<HTMLElement>('[role="radio"]');
    radios?.[options.indexOf(next)]?.focus();
    choose(next.value);
  }

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={label}
      className={cn(
        'gap-0.5 rounded-control bg-surface-2 p-0.75',
        stretch ? 'flex w-full' : 'inline-flex',
        className,
      )}
    >
      {options.map((option) => {
        const checked = option.value === chosen;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={option.value === stop?.value ? 0 : -1}
            disabled={option.disabled}
            onClick={() => choose(option.value)}
            onKeyDown={(event) => onKeyDown(event, option.value)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center rounded-segment px-2.5 text-caption font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40',
              // 44px to touch on a phone.
              'max-md:relative max-md:after:absolute max-md:after:inset-x-0',
              size === 'sm'
                ? 'h-7 max-md:after:-inset-y-2'
                : 'h-8 max-md:after:-inset-y-1.5',
              stretch && 'flex-1',
              checked
                ? 'bg-surface text-text shadow-segment'
                : 'text-text-muted',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
