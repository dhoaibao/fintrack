import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  addMonths,
  formatMonth,
  monthKey,
  monthNumber,
  monthOf,
  yearOf,
} from '../lib/calendar.js';
import { cn } from '../lib/cn.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { Button } from './button.js';
import { PickerHeader, popoverFooter } from './date-picker-calendar.js';
import { FloatingLayer } from './floating-layer.js';
import { RedesignScope } from './redesign-scope.js';

export type MonthPickerProps = {
  /** Names the stepper and the layer it opens. */
  label: string;
  /** "YYYY-MM-DD" in the time zone of the workspace (ADR-002). */
  today: string;
  /** "YYYY-MM". Without a value the stepper starts on the month of today. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (month: string) => void;
  /** The first and the last month that can be picked. */
  min?: string;
  max?: string;
  /** A line under the grid, such as when a period starts. */
  note?: ReactNode;
  className?: string;
};

const MOVES: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -4,
  ArrowDown: 4,
  PageUp: -12,
  PageDown: 12,
};

// 30px, and 44px to touch on a phone.
const step =
  'flex size-7.5 flex-none cursor-pointer items-center justify-center rounded-control text-text-2 outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent max-md:relative max-md:after:absolute max-md:after:-inset-1.75';

/** The month stepper of the redesign, whose month opens a grid of months. */
export function MonthPicker({
  label,
  today,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  note,
  className,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [ownValue, setOwnValue] = useState(defaultValue ?? monthOf(today));
  const chosen = value ?? ownValue;
  const [cursor, setCursor] = useState(chosen);
  const phone = usePhoneViewport();
  const gridRef = useRef<HTMLDivElement>(null);
  const follow = useRef(false);
  const year = yearOf(cursor);
  const thisMonth = monthOf(today);

  const allowed = (month: string) =>
    (!min || month >= min) && (!max || month <= max);
  const clamp = (month: string) =>
    min && month < min ? min : max && month > max ? max : month;

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    gridRef.current?.querySelector<HTMLElement>('[data-cursor]')?.focus();
  }, [cursor]);

  function select(month: string) {
    if (month === chosen) return;
    setOwnValue(month);
    onValueChange?.(month);
  }

  function pick(month: string) {
    setOpen(false);
    select(month);
  }

  function onKeyDown(event: KeyboardEvent) {
    const months =
      event.key === 'Home'
        ? 1 - monthNumber(cursor)
        : event.key === 'End'
          ? 12 - monthNumber(cursor)
          : MOVES[event.key];
    if (months === undefined) return;
    event.preventDefault();
    const next = clamp(addMonths(cursor, months));
    if (next === cursor) return;
    follow.current = true;
    setCursor(next);
  }

  const current = (
    <Button
      variant={phone ? 'secondary' : 'ghost'}
      size={phone ? 'lg' : 'sm'}
      className={
        phone ? undefined : 'h-8 gap-0.5 px-0 text-primary [&_svg]:size-3.5'
      }
      disabled={!allowed(thisMonth)}
      onClick={() => pick(thisMonth)}
    >
      Tháng này
      {phone ? null : <ChevronRight aria-hidden="true" strokeWidth={2.4} />}
    </Button>
  );

  return (
    <RedesignScope>
      <div
        role="group"
        aria-label={label}
        className={cn(
          'inline-flex h-9.5 items-center gap-0.5 rounded-control border border-border bg-surface px-0.75',
          className,
        )}
      >
        <button
          type="button"
          aria-label="Tháng trước"
          disabled={!allowed(addMonths(chosen, -1))}
          onClick={() => select(addMonths(chosen, -1))}
          className={step}
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-4"
            strokeWidth={2.2}
          />
        </button>
        <FloatingLayer
          title={label}
          open={open}
          onOpenChange={(next) => {
            if (next) setCursor(clamp(chosen));
            setOpen(next);
          }}
          popoverClassName="w-70"
          footer={phone ? current : undefined}
          onOpenAutoFocus={(event) => {
            const target =
              gridRef.current?.querySelector<HTMLElement>('[data-cursor]');
            if (!target) return;
            event.preventDefault();
            target.focus();
          }}
          trigger={
            <button
              type="button"
              className="flex h-7.5 cursor-pointer items-center gap-1.5 rounded-control px-1.5 text-small leading-[19px] font-semibold whitespace-nowrap text-text tabular-nums outline-hidden focus-visible:shadow-halo-button data-[state=open]:bg-surface-2 max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-1.75"
            >
              {formatMonth(chosen)}
              <ChevronDown aria-hidden="true" className="size-[15px]" />
            </button>
          }
        >
          <div className="md:p-1">
            <PickerHeader
              title={String(year)}
              previousLabel={String(year - 1)}
              nextLabel={String(year + 1)}
              previousDisabled={Boolean(min && monthKey(year - 1, 12) < min)}
              nextDisabled={Boolean(max && monthKey(year + 1, 1) > max)}
              onPrevious={() => setCursor(clamp(addMonths(cursor, -12)))}
              onNext={() => setCursor(clamp(addMonths(cursor, 12)))}
            />
            <div
              ref={gridRef}
              role="grid"
              aria-label={String(year)}
              onKeyDown={onKeyDown}
              className="flex flex-col gap-1"
            >
              {[0, 4, 8].map((start) => (
                <div key={start} role="row" className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((offset) => {
                    const month = monthKey(year, start + offset);
                    return (
                      <div
                        key={month}
                        role="gridcell"
                        aria-selected={month === chosen}
                      >
                        <button
                          type="button"
                          tabIndex={month === cursor ? 0 : -1}
                          data-cursor={month === cursor ? '' : undefined}
                          aria-label={formatMonth(month)}
                          aria-current={
                            month === thisMonth ? 'date' : undefined
                          }
                          disabled={!allowed(month)}
                          onClick={() => pick(month)}
                          className={cn(
                            'flex h-10 w-full cursor-pointer items-center justify-center rounded-icon text-small leading-4 outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 max-md:h-11',
                            month === chosen
                              ? 'bg-primary font-bold text-on-primary'
                              : 'text-text enabled:hover:bg-surface-2',
                          )}
                        >
                          T{start + offset}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            {phone ? (
              note ? (
                <p className="px-1 pt-2.5 text-caption font-medium text-text-muted">
                  {note}
                </p>
              ) : null
            ) : (
              <div
                className={cn(popoverFooter, 'mt-2 items-center gap-1 px-0.5')}
              >
                <span className="flex-1 text-caption font-medium text-text-muted">
                  {note}
                </span>
                {current}
              </div>
            )}
          </div>
        </FloatingLayer>
        <button
          type="button"
          aria-label="Tháng sau"
          disabled={!allowed(addMonths(chosen, 1))}
          onClick={() => select(addMonths(chosen, 1))}
          className={step}
        >
          <ChevronRight
            aria-hidden="true"
            className="size-4"
            strokeWidth={2.2}
          />
        </button>
      </div>
    </RedesignScope>
  );
}
