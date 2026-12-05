import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

/**
 * The chip that opens a picker where a field would take too much room
 * (ADR-071): 30px, and 44px to touch on a phone. It takes the props that the
 * layer gives its trigger.
 */
export function PickerChip({
  icon: Icon,
  valueId,
  text,
  missing,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'children' | 'type'> & {
  icon: LucideIcon;
  /** Of the text, which names the button after its label. */
  valueId: string;
  text: string;
  /** Nothing is chosen yet, and the chip says so in its color. */
  missing: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        'relative inline-flex min-h-7.5 max-w-full cursor-pointer items-center gap-1.5 rounded-icon-sm border px-2.5 py-1 text-left text-caption font-semibold tabular-nums outline-hidden focus-visible:shadow-halo-button data-[state=open]:shadow-halo-field disabled:cursor-not-allowed',
        // From the inside of the border, 8px on each side make 44px.
        'max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
        missing
          ? 'border-warning/30 bg-warning-soft text-warning'
          : 'border-border bg-surface-2 text-text-2 data-[state=open]:border-primary',
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="size-3.5 flex-none" strokeWidth={2} />
      <span id={valueId} className="min-w-0 [overflow-wrap:anywhere]">
        {text}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="size-3.25 flex-none"
        strokeWidth={2}
      />
    </button>
  );
}

/** Around a chip and its hidden label, where a field has its own column. */
export const chipFrame = 'relative flex max-w-full min-w-0 flex-col gap-1.5';
