import { formatVnd, MAX_VND_AMOUNT, parseVnMoney } from '@fintrack/shared';
import { useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { FieldError } from './field-error.js';

const QUICK_ADDS = [
  { label: '+10k', amount: 10_000n },
  { label: '+50k', amount: 50_000n },
  { label: '+100k', amount: 100_000n },
  { label: '+500k', amount: 500_000n },
];

/** What a field says about text that gives no amount. */
export const UNREADABLE_AMOUNT = 'Không đọc được số tiền. Thử “35k”.';

const KINDS = {
  expense: { sign: '\u2212' },
  income: { sign: '+' },
  transfer: { sign: '' },
} as const;

// The money field (docs/DESIGN.md, "Money"). The sign and the amount share one
// color. On a phone the 30px chips take 44px to touch, and their rows stand
// apart for that.
const LOOK = {
  panel:
    'flex flex-col gap-2 rounded-notice bg-surface-2 p-4 text-text has-[[data-amount]:focus]:shadow-halo-field',
  label: 'text-small font-semibold text-text-2',
  amount:
    'flex min-w-0 items-baseline text-[36px] leading-11 font-bold tracking-[-0.03em]',
  colors: {
    expense: 'text-text',
    income: 'text-success',
    transfer: 'text-text-muted',
  } as Record<keyof typeof KINDS, string>,
  input:
    'col-start-1 row-start-1 min-h-11 w-0 min-w-full bg-transparent tabular-nums caret-primary outline-hidden placeholder:text-text-muted',
  currency: 'text-[22px] font-semibold text-text-muted',
  chips: 'flex flex-wrap gap-2 max-md:gap-y-4',
  chip: 'inline-flex h-7.5 cursor-pointer items-center rounded-full border border-border bg-surface px-3 text-caption font-semibold text-text-2 outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
};

export type MoneyInputStatus = 'empty' | 'valid' | 'invalid';

/**
 * A form takes the amount from `onValueChange`. The field has no `name`,
 * because its text is formatted and is not the value.
 */
export type MoneyInputProps = {
  label: ReactNode;
  /**
   * Unreadable text already reports null, so passing null again does not clear
   * it. To clear the field in that state, remount it with a new `key`.
   */
  value: bigint | null;
  /** Runs on every change; the value is null unless the text can be read. */
  onValueChange: (
    value: bigint | null,
    detail: { status: MoneyInputStatus; text: string },
  ) => void;
  kind?: keyof typeof KINDS;
  /**
   * Text of zeros reads as 0, for an amount that may be nothing. Without it, a
   * zero is text that gives no amount.
   */
  allowZero?: boolean;
  /** Shown while the text itself has no error. */
  error?: ReactNode;
  /** A line under the amount while it has no error, such as its upper bound. */
  hint?: ReactNode;
  /** The right side of the label row, such as the Chi/Thu toggle. */
  headerEnd?: ReactNode;
  id?: string;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
};

const display = (amount: bigint | null) =>
  amount === null ? '' : formatVnd(amount);

export function MoneyInput({
  label,
  value,
  onValueChange,
  kind = 'expense',
  allowZero = false,
  error,
  hint,
  headerEnd,
  id,
  placeholder = '0',
  autoFocus,
  disabled = false,
  className,
}: MoneyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);

  // `amount` is what the text stands for. It is kept beside the text because
  // not every formatted amount can be read back: "500" is below the bare
  // minimum of parseVnMoney.
  const [draft, setDraft] = useState(() => ({
    seenValue: value,
    amount: value,
    text: display(value),
    touched: false,
  }));

  // The caller replaced the value, for example by clearing the form.
  if (value !== draft.seenValue) {
    setDraft(
      value === draft.amount
        ? { ...draft, seenValue: value }
        : {
            seenValue: value,
            amount: value,
            text: display(value),
            touched: false,
          },
    );
  }

  const empty = draft.text.trim() === '';
  const unreadable = !empty && draft.amount === null;
  const message = unreadable && draft.touched ? UNREADABLE_AMOUNT : error;
  const invalid = Boolean(message);
  const { sign } = KINDS[kind];

  // parseVnMoney reads no zero: an amount of a transaction is never nothing.
  const read = (text: string) =>
    allowZero && /^0+$/.test(text.trim()) ? 0n : parseVnMoney(text);

  function change(text: string, amount: bigint | null) {
    setDraft({ ...draft, text, amount });
    const status: MoneyInputStatus =
      text.trim() === '' ? 'empty' : amount === null ? 'invalid' : 'valid';
    onValueChange(amount, { status, text });
  }

  function commit() {
    const formatted = display(draft.amount);
    // Keep the typed text when the formatted form could not be read again.
    const readable = draft.amount !== null && read(formatted) === draft.amount;
    setDraft({
      ...draft,
      text: readable ? formatted : draft.text,
      touched: true,
    });
  }

  return (
    <div className={cn(LOOK.panel, className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className={LOOK.label}>
          {label}
        </label>
        {headerEnd}
      </div>
      <div
        data-amount-row=""
        onClick={() => {
          if (!disabled) inputRef.current?.focus();
        }}
        className={cn(
          'flex min-h-11 items-baseline gap-2',
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-text',
        )}
      >
        <span className={cn(LOOK.amount, LOOK.colors[kind])}>
          <span>{sign}</span>
          {/* The hidden copy of the text gives the field its width (min 44px hit width). */}
          <span className="inline-grid min-w-11 grid-cols-[minmax(0,auto)]">
            <span
              aria-hidden="true"
              className="invisible col-start-1 row-start-1 overflow-hidden pr-0.5 whitespace-pre tabular-nums"
            >
              {draft.text || placeholder}
            </span>
            <input
              ref={inputRef}
              data-amount=""
              id={inputId}
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              autoFocus={autoFocus}
              disabled={disabled}
              size={1}
              placeholder={placeholder}
              value={draft.text}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? errorId : hint ? hintId : undefined}
              // Zero width keeps the browser's own input width out of the
              // grid column, so the hidden copy alone sizes it.
              className={LOOK.input}
              onChange={(event) => {
                const text = event.target.value;
                change(text, read(text));
              }}
              onBlur={commit}
              onKeyDown={(event) => {
                // Enter also ends an input method composition.
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  commit();
                }
              }}
            />
          </span>
        </span>
        <span className={LOOK.currency}>₫</span>
      </div>
      <div className={LOOK.chips}>
        {QUICK_ADDS.map((chip) => {
          const sum = (draft.amount ?? 0n) + chip.amount;
          return (
            <button
              key={chip.label}
              type="button"
              disabled={disabled || (!unreadable && sum > MAX_VND_AMOUNT)}
              className={LOOK.chip}
              onClick={() => {
                // Adding to text that cannot be read would throw it away.
                if (!unreadable) change(formatVnd(sum), sum);
              }}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
      {invalid ? (
        <FieldError id={errorId}>{message}</FieldError>
      ) : hint ? (
        <p id={hintId} className="text-caption font-medium text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
