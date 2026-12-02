import { Clock } from 'lucide-react';
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { formatTime, parseTime } from '../lib/calendar.js';
import { cn } from '../lib/cn.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { Button } from './button.js';
import { popoverFooter } from './date-picker-calendar.js';
import { FieldError } from './field-error.js';
import { FloatingLayer } from './floating-layer.js';
import { redesignField, redesignLabel } from './input.js';
import { RedesignScope } from './redesign-scope.js';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES = Array.from({ length: 12 }, (_, step) => step * 5);

const clock = (time: string) => ({
  hour: Number(time.slice(0, 2)),
  minute: Number(time.slice(3)),
});

// The next row up or down; a typed minute between two rows moves to them.
function stepped(
  values: readonly number[],
  current: number,
  key: string,
): number | null {
  switch (key) {
    case 'ArrowUp':
      return values.findLast((value) => value < current) ?? values[0]!;
    case 'ArrowDown':
      return values.find((value) => value > current) ?? values.at(-1)!;
    case 'Home':
      return values[0]!;
    case 'End':
      return values.at(-1)!;
    default:
      return null;
  }
}

function Column({
  label,
  values,
  current,
  onChange,
  onKeyDown,
  listRef,
}: {
  label: string;
  values: readonly number[];
  current: number;
  onChange: (value: number) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  listRef: RefObject<HTMLDivElement | null>;
}) {
  const id = useId();
  // The row that is chosen, or the last one before a typed minute.
  const at = Math.max(
    0,
    values.findLastIndex((value) => value <= current),
  );

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.children[at] as HTMLElement | undefined;
    if (!list || !row) return;
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [at, listRef]);

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={label}
      // A typed minute between two rows is none of them.
      aria-activedescendant={
        values.includes(current) ? `${id}-${current}` : undefined
      }
      tabIndex={0}
      onKeyDown={(event) => {
        const next = stepped(values, current, event.key);
        if (next === null) return onKeyDown(event);
        event.preventDefault();
        onChange(next);
      }}
      // Five rows in view.
      className="relative flex h-44.5 flex-1 flex-col gap-0.5 overflow-y-auto rounded-icon-sm outline-hidden [scrollbar-width:none] focus-visible:shadow-halo-field max-md:h-57"
    >
      {values.map((value, index) => (
        <div
          key={value}
          id={`${id}-${value}`}
          role="option"
          aria-selected={value === current}
          onClick={() => onChange(value)}
          className={cn(
            'flex h-8.5 flex-none cursor-pointer items-center justify-center rounded-icon-sm text-body leading-[18px] tabular-nums max-md:h-11',
            value === current
              ? 'bg-primary font-bold text-on-primary'
              : Math.abs(index - at) > 1
                ? 'text-text-muted hover:bg-surface-2'
                : 'text-text-2 hover:bg-surface-2',
          )}
        >
          {String(value).padStart(2, '0')}
        </div>
      ))}
    </div>
  );
}

export type TimePickerProps = {
  label: string;
  /** "HH:mm" in the time zone of the workspace (ADR-002). */
  now: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  error?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
};

/**
 * The field of the redesign for a time of day. It is typed into, and its clock
 * opens a column of hours and one of minutes in steps of five.
 */
export function TimePicker({
  label,
  now,
  value,
  defaultValue,
  onValueChange,
  error,
  disabled,
  id,
  className,
}: TimePickerProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const errorId = `${fieldId}-error`;
  const invalid = Boolean(error);

  const [ownValue, setOwnValue] = useState(defaultValue ?? null);
  const chosen = value === undefined ? ownValue : value;
  // What is being typed, until Enter or the field loses the focus.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(clock(chosen ?? now));
  const hours = useRef<HTMLDivElement>(null);
  const minutes = useRef<HTMLDivElement>(null);
  const phone = usePhoneViewport();

  function commit(time: string) {
    setTyped(null);
    if (time === chosen) return;
    setOwnValue(time);
    onValueChange?.(time);
  }

  // Returns the time it read. Text that is no time leaves the last one.
  function read(): string | null {
    if (typed === null) return null;
    const time = parseTime(typed);
    if (time) commit(time);
    else setTyped(null);
    return time;
  }

  function changeOpen(next: boolean) {
    // The columns start on text that is still typed: `chosen` does not hold it
    // until the next render.
    if (next) setHeld(clock(read() ?? chosen ?? now));
    setOpen(next);
  }

  function take(time: string) {
    setOpen(false);
    commit(time);
  }

  const confirm = () => take(formatTime(held.hour, held.minute));

  function columnKey(
    event: KeyboardEvent,
    other: RefObject<HTMLDivElement | null>,
  ) {
    if (event.key === 'Enter') {
      event.preventDefault();
      confirm();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      other.current?.focus();
    }
  }

  const size = phone ? 'lg' : 'sm';
  const height = phone ? undefined : 'h-7.5';
  const actions = (
    <>
      <Button
        variant={phone ? 'secondary' : 'ghost'}
        size={size}
        className={height}
        onClick={() => take(now)}
      >
        Bây giờ
      </Button>
      <Button size={size} className={height} onClick={confirm}>
        Xong
      </Button>
    </>
  );

  return (
    <RedesignScope>
      <div className={cn('flex flex-col gap-1.5', className)}>
        <label
          id={labelId}
          htmlFor={fieldId}
          className={redesignLabel(disabled)}
        >
          {label}
        </label>
        <div className={cn('relative flex h-10', disabled && 'opacity-60')}>
          <input
            id={fieldId}
            disabled={disabled}
            inputMode="text"
            autoComplete="off"
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            value={typed ?? chosen ?? ''}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => read()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                // Enter that only reads the text must not also send a form.
                if (typed !== null) event.preventDefault();
                read();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                changeOpen(true);
              }
            }}
            // The box behind it draws the field, so that the layer stands
            // under all of it.
            className="peer relative z-10 mr-10 min-w-0 flex-1 rounded-control bg-transparent pl-3 text-body text-text tabular-nums caret-primary outline-hidden placeholder:text-text-muted disabled:cursor-not-allowed"
          />
          <FloatingLayer
            title={label}
            open={open}
            onOpenChange={changeOpen}
            popoverClassName="w-50"
            footer={phone ? actions : undefined}
            onOpenAutoFocus={(event) => {
              if (!hours.current) return;
              event.preventDefault();
              hours.current.focus();
            }}
            trigger={
              <button
                type="button"
                disabled={disabled}
                aria-labelledby={labelId}
                className={cn(
                  redesignField(invalid),
                  'absolute inset-0 flex cursor-pointer items-center justify-end peer-focus:border-primary peer-focus:shadow-halo-field focus-visible:border-primary focus-visible:shadow-halo-field data-[state=open]:border-primary data-[state=open]:shadow-halo-field disabled:cursor-not-allowed disabled:opacity-100',
                  invalid &&
                    'peer-focus:border-danger peer-focus:shadow-halo-error focus-visible:border-danger focus-visible:shadow-halo-error data-[state=open]:border-danger data-[state=open]:shadow-halo-error',
                )}
              >
                <Clock aria-hidden="true" className="size-4 flex-none" />
              </button>
            }
          >
            <div className="md:p-0.5">
              <div className="flex items-center gap-1.5">
                <Column
                  label="Giờ"
                  values={HOURS}
                  current={held.hour}
                  onChange={(hour) => setHeld((time) => ({ ...time, hour }))}
                  onKeyDown={(event) => columnKey(event, minutes)}
                  listRef={hours}
                />
                <span
                  aria-hidden="true"
                  className="text-h2 leading-[23px] text-text-muted"
                >
                  :
                </span>
                <Column
                  label="Phút"
                  values={MINUTES}
                  current={held.minute}
                  onChange={(minute) =>
                    setHeld((time) => ({ ...time, minute }))
                  }
                  onKeyDown={(event) => columnKey(event, hours)}
                  listRef={minutes}
                />
              </div>
              {phone ? null : (
                <div
                  className={cn(popoverFooter, 'mt-2 justify-between px-0.5')}
                >
                  {actions}
                </div>
              )}
            </div>
          </FloatingLayer>
        </div>
        {invalid ? <FieldError id={errorId}>{error}</FieldError> : null}
      </div>
    </RedesignScope>
  );
}
