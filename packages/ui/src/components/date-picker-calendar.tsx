import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  addDays,
  addMonths,
  formatCalendarTitle,
  formatDate,
  monthOf,
  monthWeeks,
  shiftByMonths,
  weekdayOf,
  type DateRange,
} from '../lib/calendar.js';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy, useLanguage } from '../lib/language.js';
import { Button } from './button.js';
import { FieldError } from './field-error.js';
import { FloatingLayer } from './floating-layer.js';
import { redesignField, redesignLabel } from './input.js';
import { chipFrame, PickerChip } from './picker-chip.js';

// The parts the date, range, and month pickers share (docs/DESIGN.md,
// "Pickers").

export type DayMark = { date: string; kind: 'debt' | 'recurring' };

const DOTS = {
  debt: 'bg-warning',
  recurring: 'bg-text-muted',
} as const;

const KINDS = ['debt', 'recurring'] as const;

/**
 * The row of actions under a layer that floats; a sheet keeps its own. It stays
 * in view while a short window makes the layer scroll.
 */
export const popoverFooter =
  'sticky -bottom-1.5 z-10 mt-1.5 -mb-1 flex gap-2 border-t border-border bg-surface pt-2.5 pb-1 dark:border-border-strong dark:bg-surface-2';

/** The height of a button in that row. */
export const popoverAction = 'h-8';

export function PickerHeader({
  title,
  previousLabel,
  nextLabel,
  previousDisabled,
  nextDisabled,
  onPrevious,
  onNext,
}: {
  title: string;
  previousLabel: string;
  nextLabel: string;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  // 30px, and 44px to touch on a phone.
  const arrow =
    'size-7.5 max-md:relative max-md:after:absolute max-md:after:-inset-2';

  return (
    <div className="flex items-center justify-between px-1 pt-1 pb-2">
      <Button
        variant="secondary"
        size="icon-sm"
        className={arrow}
        aria-label={previousLabel}
        disabled={previousDisabled}
        onClick={onPrevious}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span aria-live="polite" className="text-body font-bold tabular-nums">
        {title}
      </span>
      <Button
        variant="secondary"
        size="icon-sm"
        className={arrow}
        aria-label={nextLabel}
        disabled={nextDisabled}
        onClick={onNext}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}

function moved(key: string, date: string): string | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1);
    case 'ArrowRight':
      return addDays(date, 1);
    case 'ArrowUp':
      return addDays(date, -7);
    case 'ArrowDown':
      return addDays(date, 7);
    case 'Home':
      return addDays(date, -weekdayOf(date));
    case 'End':
      return addDays(date, 6 - weekdayOf(date));
    case 'PageUp':
      return shiftByMonths(date, -1);
    case 'PageDown':
      return shiftByMonths(date, 1);
    default:
      return null;
  }
}

export type CalendarProps = {
  /** The day that takes the focus; the grid shows its month. */
  cursor: string;
  onCursorChange: (date: string) => void;
  today: string;
  onPick: (date: string) => void;
  selected?: string | null;
  /** Given, the grid picks a range; an end of null is not picked yet. */
  range?: { from: string; to: DateRange['to'] | null } | null;
  marks?: readonly DayMark[];
};

/** A month of days from Monday, with one stop for the Tab key. */
export function Calendar({
  cursor,
  onCursorChange,
  today,
  onPick,
  selected,
  range,
  marks = [],
}: CalendarProps) {
  const language = useLanguage();
  const copy = useCopy(UI_COPY);
  const month = monthOf(cursor);
  const gridRef = useRef<HTMLDivElement>(null);
  const follow = useRef(false);

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    gridRef.current?.querySelector<HTMLElement>('[data-cursor]')?.focus();
  }, [cursor]);

  function onKeyDown(event: KeyboardEvent) {
    const next = moved(event.key, cursor);
    if (!next) return;
    event.preventDefault();
    follow.current = true;
    onCursorChange(next);
  }

  function day(date: string) {
    const kinds = marks.filter((mark) => mark.date === date);
    const debt = kinds.some((mark) => mark.kind === 'debt');
    const end = range?.to ?? null;
    const first = range ? date === range.from : false;
    const last = date === end;
    const inside = Boolean(range && end && date >= range.from && date <= end);
    const picked = range ? first || last : date === selected;
    const band =
      inside && !(first && last)
        ? first
          ? 'bg-linear-to-r from-transparent from-50% to-primary-soft to-50%'
          : last
            ? 'bg-linear-to-l from-transparent from-50% to-primary-soft to-50%'
            : 'bg-primary-soft'
        : undefined;

    return (
      <div key={date} role="gridcell" aria-selected={picked || inside}>
        <button
          type="button"
          tabIndex={date === cursor ? 0 : -1}
          data-cursor={date === cursor ? '' : undefined}
          aria-current={date === today ? 'date' : undefined}
          aria-label={[
            formatDate(date),
            ...kinds.map((mark) => copy.marks[mark.kind]),
          ].join(', ')}
          onClick={() => onPick(date)}
          className="group flex h-8.5 w-full cursor-pointer items-center outline-hidden max-md:h-11"
        >
          <span className={cn('flex h-8.5 w-full justify-center', band)}>
            <span
              className={cn(
                'relative flex size-8.5 items-center justify-center rounded-full text-small leading-4 tabular-nums group-focus-visible:shadow-halo-button',
                monthOf(date) === month ? 'text-text' : 'text-text-muted',
                date === today && 'border-[1.5px] border-primary',
                picked
                  ? 'bg-primary font-bold text-on-primary'
                  : !inside && 'group-hover:bg-surface-2',
              )}
            >
              {Number(date.slice(8))}
              {kinds.length > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute bottom-0.75 left-1/2 -ml-0.5 size-1 rounded-full',
                    picked
                      ? 'bg-on-primary'
                      : DOTS[debt ? 'debt' : 'recurring'],
                  )}
                />
              ) : null}
            </span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <>
      <PickerHeader
        title={formatCalendarTitle(month, language)}
        // Named by where they lead: "Tháng trước" is also a range preset.
        previousLabel={formatCalendarTitle(addMonths(month, -1), language)}
        nextLabel={formatCalendarTitle(addMonths(month, 1), language)}
        onPrevious={() => onCursorChange(shiftByMonths(cursor, -1))}
        onNext={() => onCursorChange(shiftByMonths(cursor, 1))}
      />
      <div
        ref={gridRef}
        role="grid"
        aria-label={formatCalendarTitle(month, language)}
        aria-multiselectable={range !== undefined || undefined}
        onKeyDown={onKeyDown}
        className="flex flex-col gap-y-0.5"
      >
        <div role="row" className="grid grid-cols-7">
          {copy.weekdays.map((name) => (
            <span
              key={name}
              role="columnheader"
              className="flex h-7 items-center justify-center text-overline tracking-normal text-text-muted"
            >
              {name}
            </span>
          ))}
        </div>
        {monthWeeks(month).map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7">
            {week.map(day)}
          </div>
        ))}
      </div>
      {marks.length > 0 ? <Legend /> : null}
    </>
  );
}

// A mark is never told by its color alone.
function Legend() {
  const copy = useCopy(UI_COPY);
  return (
    <ul className="flex flex-wrap gap-2.5 px-1 pt-2.5 text-caption font-medium text-text-muted">
      <li className="flex items-center gap-1.25">
        <span
          aria-hidden="true"
          className="size-3 rounded-full border-[1.5px] border-primary"
        />
        {copy.today}
      </li>
      {KINDS.map((kind) => (
        <li key={kind} className="flex items-center gap-1.25">
          <span
            aria-hidden="true"
            className={cn('size-1.25 rounded-full', DOTS[kind])}
          />
          {copy.marks[kind]}
        </li>
      ))}
    </ul>
  );
}

export type PickerFieldProps = {
  label: string;
  /** What the field reads, or null while nothing is picked. */
  text: string | null;
  placeholder?: string;
  icon: LucideIcon;
  error?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  /**
   * Opens the picker from a chip instead of a field (ADR-071). The label is
   * then heard and not seen.
   */
  chip?: boolean;
};

/** A field that opens its picker under it, or in a BottomSheet on a phone. */
export function PickerField({
  label,
  text,
  placeholder: givenPlaceholder,
  icon: Icon,
  error,
  disabled,
  id,
  className,
  chip = false,
  open,
  onOpenChange,
  popoverClassName,
  footer,
  children,
}: PickerFieldProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  popoverClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const copy = useCopy(UI_COPY);
  const placeholder = givenPlaceholder ?? copy.choose;
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const valueId = `${fieldId}-value`;
  const errorId = `${fieldId}-error`;
  const invalid = Boolean(error);
  const layerRef = useRef<HTMLDivElement>(null);

  const triggerProps = {
    id: fieldId,
    disabled,
    'aria-labelledby': `${labelId} ${valueId}`,
    'aria-describedby': invalid ? errorId : undefined,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        onOpenChange(true);
      }
    },
  };

  return (
    <div className={chip ? chipFrame : 'flex flex-col gap-1.5'}>
      <label
        id={labelId}
        htmlFor={fieldId}
        className={chip ? 'sr-only' : redesignLabel(disabled)}
      >
        {label}
      </label>
      <FloatingLayer
        title={label}
        open={open}
        onOpenChange={onOpenChange}
        popoverClassName={popoverClassName}
        footer={footer}
        // The picker starts on its value rather than on a button before it.
        onOpenAutoFocus={(event) => {
          const cursor =
            layerRef.current?.querySelector<HTMLElement>('[data-cursor]');
          if (!cursor) return;
          event.preventDefault();
          cursor.focus();
        }}
        trigger={
          chip ? (
            <PickerChip
              {...triggerProps}
              icon={Icon}
              valueId={valueId}
              text={text ?? placeholder}
              missing={text === null}
              className={className}
            />
          ) : (
            <button
              type="button"
              {...triggerProps}
              className={cn(
                redesignField(invalid),
                'flex cursor-pointer items-center gap-2 text-left tabular-nums data-[state=open]:border-primary data-[state=open]:shadow-halo-field disabled:cursor-not-allowed',
                invalid &&
                  'data-[state=open]:border-danger data-[state=open]:shadow-halo-error',
                className,
              )}
            >
              <span
                id={valueId}
                className={cn(
                  'min-w-0 flex-1 truncate',
                  text === null && 'text-text-muted',
                )}
              >
                {text ?? placeholder}
              </span>
              <Icon aria-hidden="true" className="size-4 flex-none" />
            </button>
          )
        }
      >
        <div ref={layerRef} className="md:p-1">
          {children}
        </div>
      </FloatingLayer>
      {invalid ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
