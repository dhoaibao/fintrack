import { cn } from '@fintrack/ui';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// A chip over a native control: S-QuickAdd-Desktop.dc.html:41, and 44px high on
// mobile (S-QuickAdd-Mobile.dc.html:53). The control is invisible and covers the
// chip, so that the platform's own picker opens.
function ChipFrame({
  Icon,
  value,
  children,
}: {
  Icon: LucideIcon;
  value: string;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-ink-100 pr-2.5 pl-3 text-small text-ink-900 has-focus-visible:shadow-button-ring lg:h-9">
      <Icon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-ink-600"
        strokeWidth={2.2}
      />
      <strong aria-hidden="true" className="truncate font-bold">
        {value}
      </strong>
      <ChevronDown
        aria-hidden="true"
        className="size-3.5 shrink-0 text-ink-400"
        strokeWidth={2.4}
      />
      {children}
    </span>
  );
}

const CONTROL = 'absolute inset-0 size-full cursor-pointer opacity-0';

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
    <ChipFrame Icon={Icon} value={selected?.name ?? placeholder}>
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
