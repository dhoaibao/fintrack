import { cn } from '@fintrack/ui';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// A chip over a native control. The control is invisible and covers the chip,
// so that the platform's own picker opens; on a phone it reaches 44px (ADR-054).
function ChipFrame({
  Icon,
  value,
  missing = false,
  children,
}: {
  Icon: LucideIcon;
  value: string;
  /** Nothing is chosen yet, and a save needs it. */
  missing?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'relative inline-flex min-h-7.5 max-w-full items-center gap-1.5 rounded-icon-sm border px-2.5 py-1 text-caption font-semibold has-focus-visible:shadow-halo-button',
        missing
          ? 'border-warning/30 bg-warning-soft text-warning'
          : 'border-border bg-surface-2 text-text-2',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2} />
      <span aria-hidden="true" className="min-w-0 [overflow-wrap:anywhere]">
        {value}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="size-3.25 shrink-0"
        strokeWidth={2}
      />
      {children}
    </span>
  );
}

const CONTROL =
  'absolute inset-x-0 top-0 h-full w-full cursor-pointer opacity-0 max-md:-top-1.75 max-md:h-11';

export function SelectChip({
  Icon,
  label,
  placeholder,
  value,
  options,
  onChange,
}: {
  Icon: LucideIcon;
  /** The accessible name of the control. */
  label: string;
  placeholder: string;
  value: string | null;
  options: readonly { id: string; name: string; group?: string }[];
  onChange: (id: string) => void;
}) {
  const selected = options.find((option) => option.id === value);
  const groups = [...new Set(options.map((option) => option.group ?? ''))];
  const render = (group: string) =>
    options
      .filter((option) => (option.group ?? '') === group)
      .map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ));

  return (
    <ChipFrame
      Icon={Icon}
      value={selected?.name ?? placeholder}
      missing={!selected}
    >
      <select
        aria-label={label}
        value={selected?.id ?? ''}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
        }}
        className={cn(CONTROL, 'appearance-none')}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {groups.map((group) =>
          group === '' ? (
            render(group)
          ) : (
            <optgroup key={group} label={group}>
              {render(group)}
            </optgroup>
          ),
        )}
      </select>
    </ChipFrame>
  );
}

export function DateChip({
  Icon,
  label,
  value,
  text,
  onChange,
}: {
  Icon: LucideIcon;
  label: string;
  value: string;
  /** What the chip shows for `value`. */
  text: string;
  onChange: (date: string) => void;
}) {
  return (
    <ChipFrame Icon={Icon} value={text}>
      <input
        type="date"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // A click on an invisible date field opens no picker by itself.
        onClick={(event) => {
          try {
            event.currentTarget.showPicker?.();
          } catch {
            // The field still takes a typed date.
          }
        }}
        className={CONTROL}
      />
    </ChipFrame>
  );
}
