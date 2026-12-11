import { formatVnd, parseMoneyField } from '@fintrack/shared';
import { ChevronRight, ListFilter, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { UI_COPY, UNREADABLE_AMOUNT } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { Button } from './button.js';
import { Checkbox } from './checkbox.js';
import { Chip } from './chip.js';
import { popoverAction, popoverFooter } from './date-picker-calendar.js';
import { FieldError } from './field-error.js';
import { FloatingLayer } from './floating-layer.js';
import { redesignField } from './input.js';

// The filter of a list in the redesign (docs/DESIGN.md, "Filters"). The
// caller holds the values and builds the sections.

export type FilterPopoverProps = {
  /** How many filters apply now. */
  count?: number;
  /** Such as how many rows the filters would show. */
  applyLabel: string;
  onApply: () => void;
  onClear: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The sections, top to bottom. */
  children: ReactNode;
};

export function FilterPopover({
  count = 0,
  applyLabel,
  onApply,
  onClear,
  open: openProp,
  onOpenChange,
  children,
}: FilterPopoverProps) {
  const copy = useCopy(UI_COPY);
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const phone = usePhoneViewport();
  // Clearing builds the sections anew: text that gave no amount is no value
  // that the caller could clear.
  const [cleared, setCleared] = useState(0);

  function changeOpen(next: boolean) {
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  const size = phone ? 'lg' : 'sm';
  const height = phone ? undefined : popoverAction;
  const actions = (
    <>
      <Button
        variant={phone ? 'secondary' : 'ghost'}
        size={size}
        className={height}
        onClick={() => {
          setCleared((times) => times + 1);
          onClear();
        }}
      >
        {copy.clearFilter}
      </Button>
      <Button
        size={size}
        className={height}
        onClick={() => {
          onApply();
          changeOpen(false);
        }}
      >
        {applyLabel}
      </Button>
    </>
  );

  return (
    <FloatingLayer
      title={copy.filter}
      open={open}
      onOpenChange={changeOpen}
      popoverClassName="w-72.5"
      footer={phone ? actions : undefined}
      trigger={
        <Button
          variant="secondary"
          size="sm"
          className={cn(
            'max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-1.5',
            count > 0 && 'border-primary',
          )}
        >
          <ListFilter aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {count > 0 ? copy.filterCount(count) : copy.filter}
        </Button>
      }
    >
      <div key={cleared}>{children}</div>
      {phone ? null : (
        <div className={cn(popoverFooter, 'mt-0 justify-between px-2.5 pb-1')}>
          {actions}
        </div>
      )}
    </FloatingLayer>
  );
}

export type FilterSectionProps = {
  heading: string;
  /** A link under the section, such as to the rest of a long list. */
  more?: { label: string; onClick: () => void };
  children: ReactNode;
};

export function FilterSection({ heading, more, children }: FilterSectionProps) {
  const headingId = useId();

  return (
    <div role="group" aria-labelledby={headingId} className="group/section">
      <div
        aria-hidden="true"
        className="mx-1 my-1.5 h-px bg-border group-first/section:hidden dark:bg-border-strong"
      />
      <div
        id={headingId}
        className="px-2.5 pt-2 pb-1 text-overline text-text-muted uppercase"
      >
        {heading}
      </div>
      {children}
      {more ? (
        <div className="px-2.5 pt-0.5 pb-1.5">
          <button
            type="button"
            onClick={more.onClick}
            className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 rounded-badge text-small leading-[19px] font-semibold text-primary outline-hidden focus-visible:shadow-halo-button max-md:min-h-11"
          >
            {more.label}
            <ChevronRight
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={2.4}
            />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export type FilterOptionProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Such as the icon of a category, 24px. */
  leading?: ReactNode;
  count?: number;
  children: ReactNode;
};

/** A row with a box, in a section that picks any number of values. */
export function FilterOption({
  checked,
  onCheckedChange,
  leading,
  count,
  children,
}: FilterOptionProps) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 hover:bg-surface-2 max-md:min-h-11">
      <Checkbox
        checked={checked}
        onChange={(event) => onCheckedChange(event.target.checked)}
      />
      {leading}
      <span className="min-w-0 flex-1 truncate text-body leading-[19px] text-text">
        {children}
      </span>
      {count === undefined ? null : (
        <span className="text-caption leading-[17px] font-medium text-text-muted tabular-nums">
          {count}
        </span>
      )}
    </label>
  );
}

export type FilterChipsProps = {
  options: readonly { value: string; label: string }[];
  value: readonly string[];
  onValueChange: (value: string[]) => void;
  /** Given, a first chip that clears the others, pressed while none is. */
  allLabel?: string;
};

export function FilterChips({
  options,
  value,
  onValueChange,
  allLabel,
}: FilterChipsProps) {
  return (
    // The rows keep apart the touch areas of a phone.
    <div className="flex flex-wrap gap-x-1.5 gap-y-1.5 px-2.5 pt-1 pb-2 max-md:gap-y-4">
      {allLabel ? (
        <Chip selected={value.length === 0} onClick={() => onValueChange([])}>
          {allLabel}
        </Chip>
      ) : null}
      {options.map((option) => {
        const selected = value.includes(option.value);
        return (
          <Chip
            key={option.value}
            selected={selected}
            onClick={() =>
              onValueChange(
                selected
                  ? value.filter((item) => item !== option.value)
                  : [...value, option.value],
              )
            }
          >
            {option.label}
          </Chip>
        );
      })}
    </div>
  );
}

export type AmountRange = { min: bigint | null; max: bigint | null };

export type FilterAmountRangeProps = {
  value: AmountRange;
  onValueChange: (value: AmountRange) => void;
};

/**
 * The least and the most amount of a filter, typed as "50k" or "2tr5". The
 * caller keeps the range object that it is given: another object counts as a
 * replacement, such as a cleared filter, and empties unreadable text.
 */
export function FilterAmountRange({
  value,
  onValueChange,
}: FilterAmountRangeProps) {
  const copy = useCopy(UI_COPY);
  // The range that the fields last saw or sent. Unreadable text reports null,
  // so a replacement by null shows only in the object.
  const [seen, setSeen] = useState({ range: value, replaced: 0 });
  if (value !== seen.range) {
    setSeen({ range: value, replaced: seen.replaced + 1 });
  }

  function report(range: AmountRange) {
    setSeen((before) => ({ ...before, range }));
    onValueChange(range);
  }

  return (
    <div className="grid grid-cols-2 gap-2 px-2.5 pt-1 pb-2">
      <Amount
        label={copy.from}
        value={value.min}
        replaced={seen.replaced}
        onValueChange={(min) => report({ ...value, min })}
      />
      <Amount
        label={copy.upTo}
        value={value.max}
        replaced={seen.replaced}
        onValueChange={(max) => report({ ...value, max })}
      />
    </div>
  );
}

function Amount({
  label,
  value,
  replaced,
  onValueChange,
}: {
  label: string;
  value: bigint | null;
  /** How many times the caller has replaced the range. */
  replaced: number;
  onValueChange: (value: bigint | null) => void;
}) {
  const errorId = useId();
  const unreadable = useCopy(UNREADABLE_AMOUNT);
  const show = (amount: bigint | null) =>
    amount === null ? '' : formatVnd(amount);
  const [draft, setDraft] = useState({ value, replaced, text: show(value) });
  const [left, setLeft] = useState(false);

  if (value !== draft.value) {
    setDraft({ value, replaced, text: show(value) });
  } else if (replaced !== draft.replaced) {
    // Text that gave no amount is of the range that is gone.
    setDraft({ value, replaced, text: value === null ? '' : draft.text });
  }

  const invalid = left && draft.text.trim() !== '' && draft.value === null;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          redesignField(false),
          'flex items-center gap-2 focus-within:border-primary focus-within:shadow-halo-field',
          invalid &&
            'border-danger shadow-halo-error focus-within:border-danger focus-within:shadow-halo-error',
        )}
      >
        <input
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          placeholder={label}
          autoComplete="off"
          value={draft.text}
          onChange={(event) => {
            const text = event.target.value;
            const amount = parseMoneyField(text);
            setDraft({ value: amount, replaced, text });
            setLeft(false);
            onValueChange(amount);
          }}
          onBlur={() => setLeft(true)}
          className="min-w-0 flex-1 bg-transparent tabular-nums caret-primary outline-hidden placeholder:text-text-muted"
        />
        <span
          aria-hidden="true"
          className="text-small leading-[19px] font-semibold text-text-muted"
        >
          ₫
        </span>
      </div>
      {invalid ? <FieldError id={errorId}>{unreadable}</FieldError> : null}
    </div>
  );
}

export type AppliedFilter = {
  key: string;
  label: string;
  onRemove: () => void;
};

export type AppliedFiltersProps = {
  filters: readonly AppliedFilter[];
  onClearAll: () => void;
};

// Reaches 44px around a small control on a phone.
const reach =
  'relative max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2';

/** The filters that apply, each with a button that takes it away. */
export function AppliedFilters({ filters, onClearAll }: AppliedFiltersProps) {
  const copy = useCopy(UI_COPY);
  if (filters.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 max-md:gap-y-4">
      <ul className="contents">
        {filters.map((filter) => (
          <li
            key={filter.key}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary-soft pr-1.5 pl-2.5 text-caption font-semibold text-primary"
          >
            {filter.label}
            <button
              type="button"
              aria-label={copy.removeFilter(filter.label)}
              onClick={filter.onRemove}
              className={cn(
                reach,
                'flex size-4 cursor-pointer items-center justify-center rounded-full outline-hidden focus-visible:shadow-halo-button',
              )}
            >
              <X aria-hidden="true" className="size-[13px]" strokeWidth={2.4} />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onClearAll}
        className={cn(
          'cursor-pointer rounded-badge text-caption leading-7 font-semibold text-text-muted outline-hidden focus-visible:shadow-halo-button',
          // The space keeps it off the 44px of the button before it.
          'relative max-md:ml-0.5 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
        )}
      >
        {copy.clearAll}
      </button>
    </div>
  );
}
