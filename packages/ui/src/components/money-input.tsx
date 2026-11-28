import { formatVnd, MAX_VND_AMOUNT, parseVnMoney } from '@fintrack/shared';
import { useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { FieldError } from './field-error.js';

// C-Controls.dc.html:201.
const QUICK_ADDS = [
  { label: '+10k', amount: 10_000n },
  { label: '+50k', amount: 50_000n },
  { label: '+100k', amount: 100_000n },
  { label: '+500k', amount: 500_000n },
];

// C-Controls.dc.html:84.
const UNREADABLE = 'Không đọc được số tiền. Thử “35k”.';

// C-Controls.dc.html:200: the sign and the amount share one color.
// On bg-ink-100, neutral text uses ink-600 rather than ink-500 (DESIGN.md).
const KINDS = {
  expense: { sign: '\u2212', color: 'text-ink-900' },
  income: { sign: '+', color: 'text-success-fg' },
  transfer: { sign: '', color: 'text-ink-600' },
} as const;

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
  /** Shown while the text itself has no error. */
  error?: ReactNode;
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

// F02 "Ô số tiền": C-Controls.dc.html:100-114.
export function MoneyInput({
  label,
  value,
  onValueChange,
  kind = 'expense',
  error,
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
  const message = unreadable && draft.touched ? UNREADABLE : error;
  const invalid = Boolean(message);
  const { sign, color } = KINDS[kind];

  function change(text: string, amount: bigint | null) {
    setDraft({ ...draft, text, amount });
    const status: MoneyInputStatus =
      text.trim() === '' ? 'empty' : amount === null ? 'invalid' : 'valid';
    onValueChange(amount, { status, text });
  }

  function commit() {
    const formatted = display(draft.amount);
    // Keep the typed text when the formatted form could not be read again.
    const readable =
      draft.amount !== null && parseVnMoney(formatted) === draft.amount;
    setDraft({
      ...draft,
      text: readable ? formatted : draft.text,
      touched: true,
    });
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-lg bg-ink-100 p-5 has-[[data-amount]:focus]:shadow-focus-ring',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-small font-semibold">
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
        <span
          className={cn(
            // 44/52: C-Controls.dc.html:109.
            'flex min-w-0 items-baseline text-[44px] leading-13 font-extrabold tracking-[-0.04em]',
            color,
          )}
        >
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
              aria-describedby={invalid ? errorId : undefined}
              // Zero width keeps the browser's own input width out of the
              // grid column, so the hidden copy alone sizes it.
              className="col-start-1 row-start-1 min-h-11 w-0 min-w-full bg-transparent tabular-nums caret-brand-600 outline-hidden placeholder:text-ink-600"
              onChange={(event) => {
                const text = event.target.value;
                change(text, parseVnMoney(text));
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
        {/* 29px: C-Controls.dc.html:110. ink-600 on bg-ink-100. */}
        <span className="text-[29px] font-semibold text-ink-600">₫</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {QUICK_ADDS.map((chip) => {
          const sum = (draft.amount ?? 0n) + chip.amount;
          return (
            <button
              key={chip.label}
              type="button"
              disabled={disabled || (!unreadable && sum > MAX_VND_AMOUNT)}
              className="inline-flex h-11 cursor-pointer items-center rounded-full bg-card px-3.5 text-small font-semibold outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 lg:h-9"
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
      {invalid ? <FieldError id={errorId}>{message}</FieldError> : null}
    </div>
  );
}
