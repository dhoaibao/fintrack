import { formatVnd, MAX_VND_AMOUNT, parseQuickMoney } from '@fintrack/shared';
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn.js';
import { UNREADABLE_AMOUNT } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { FieldError } from './field-error.js';

const QUICK_ADDS = [
  { label: '+10k', amount: 10_000n },
  { label: '+50k', amount: 50_000n },
  { label: '+100k', amount: 100_000n },
  { label: '+500k', amount: 500_000n },
];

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

const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, '.');

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function countDigits(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (isDigitCode(text.charCodeAt(i))) count += 1;
  }
  return count;
}

function caretOffsetForDigits(text: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (isDigitCode(text.charCodeAt(i))) {
      seen += 1;
      if (seen === digitCount) return i + 1;
    }
  }
  return text.length;
}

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
  const unreadableMessage = useCopy(UNREADABLE_AMOUNT);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const lastDeleteKeyRef = useRef<'backspace' | 'delete' | null>(null);
  const pendingCaretRef = useRef<number | null>(null);

  // `amount` is what the text stands for. It is kept beside the text because
  // not every formatted amount can be read back: "500" is below the bare
  // minimum of the parser.
  const [draft, setDraft] = useState(() => ({
    seenValue: value,
    amount: value,
    text: display(value),
    touched: false,
    autoGrouped: false,
    decimalDot: false,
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
            autoGrouped: false,
            decimalDot: false,
          },
    );
  }

  useLayoutEffect(() => {
    const targetDigits = pendingCaretRef.current;
    if (targetDigits === null) return;
    pendingCaretRef.current = null;
    const input = inputRef.current;
    if (!input || document.activeElement !== input) return;
    const pos = caretOffsetForDigits(draft.text, targetDigits);
    input.setSelectionRange(pos, pos);
  }, [draft.text]);

  const empty = draft.text.trim() === '';
  const unreadable = !empty && draft.amount === null;
  const message = unreadable && draft.touched ? unreadableMessage : error;
  const invalid = Boolean(message);
  const { sign } = KINDS[kind];

  // The parser reads no zero: an amount of a transaction is never nothing.
  const read = (text: string) =>
    allowZero && /^0+$/.test(text.trim()) ? 0n : parseQuickMoney(text);

  function change(
    text: string,
    amount: bigint | null,
    flags: { autoGrouped?: boolean; decimalDot?: boolean } = {},
  ) {
    setDraft({
      ...draft,
      text,
      amount,
      autoGrouped: flags.autoGrouped ?? false,
      decimalDot: flags.decimalDot ?? false,
    });
    const status: MoneyInputStatus =
      text.trim() === '' ? 'empty' : amount === null ? 'invalid' : 'valid';
    onValueChange(amount, { status, text });
  }

  function handleInputChange(
    rawText: string,
    rawSelStart: number | null,
    isComposing: boolean,
  ) {
    const lastDeleteKey = lastDeleteKeyRef.current;
    lastDeleteKeyRef.current = null;

    if (isComposing) {
      pendingCaretRef.current = null;
      change(rawText, read(rawText));
      return;
    }

    // Backspacing or deleting across an auto-inserted dot removes the adjacent
    // digit instead of re-inserting the dot in place.
    if (
      !draft.decimalDot &&
      /^[1-9]\d*(?:\.\d*)*$/.test(draft.text) &&
      rawSelStart !== null &&
      rawText.length === draft.text.length - 1 &&
      draft.text[rawSelStart] === '.' &&
      rawText ===
        draft.text.slice(0, rawSelStart) + draft.text.slice(rawSelStart + 1)
    ) {
      const removeAt =
        lastDeleteKey === 'delete' ? rawSelStart : rawSelStart - 1;
      const modified =
        removeAt >= 0 && removeAt < rawText.length
          ? rawText.slice(0, removeAt) + rawText.slice(removeAt + 1)
          : rawText;
      const digits = modified.replaceAll('.', '');
      const nextText = /^[1-9]\d*$/.test(digits) ? groupDigits(digits) : digits;
      pendingCaretRef.current = countDigits(
        rawText.slice(0, Math.max(0, removeAt)),
      );
      change(nextText, read(nextText), {
        autoGrouped: nextText.includes('.'),
      });
      return;
    }

    if (/^[1-9]\d*(?:\.\d*)*$/.test(rawText)) {
      const dotCount = rawText.match(/\./g)?.length ?? 0;
      const hadDots = draft.text.includes('.');

      // Keep an explicitly typed single decimal dot (e.g. "1." -> "1.2tr").
      if (
        (dotCount === 1 &&
          rawText.endsWith('.') &&
          (!hadDots || draft.decimalDot)) ||
        (draft.decimalDot && /^[1-9]\d*\.\d{1,3}$/.test(rawText))
      ) {
        change(rawText, read(rawText), { decimalDot: true });
        return;
      }

      if (/^[1-9]\d*(?:\.\d+)*$/.test(rawText)) {
        const digits = rawText.replaceAll('.', '');
        const nextText = groupDigits(digits);
        if (nextText !== rawText && rawSelStart !== null) {
          pendingCaretRef.current = countDigits(rawText.slice(0, rawSelStart));
        }
        change(nextText, read(nextText), {
          autoGrouped: nextText !== digits,
        });
        return;
      }

      change(rawText, read(rawText));
      return;
    }

    // If the user typed a shorthand unit right after auto-grouped digits
    // (e.g. typing "1500k" fast after "1.500"), unwrap the auto-inserted dots
    // so the shorthand still parses.
    if (draft.autoGrouped) {
      const match = /^([1-9]\d*(?:\.\d{3})+)(\s*[a-zA-Z\u00C0-\u024F].*)$/.exec(
        rawText,
      );
      if (match) {
        const unwrapped = match[1]!.replaceAll('.', '') + match[2]!;
        const amount = read(unwrapped);
        if (amount !== null) {
          change(unwrapped, amount);
          return;
        }
      }
    }

    const keepDecimalDot =
      draft.decimalDot && /^[1-9]\d*\.\d{0,3}/.test(rawText);
    change(rawText, read(rawText), { decimalDot: keepDecimalDot });
  }

  function commit() {
    const formatted = display(draft.amount);
    // Keep the typed text when the formatted form could not be read again.
    const readable = draft.amount !== null && read(formatted) === draft.amount;
    setDraft({
      ...draft,
      text: readable ? formatted : draft.text,
      touched: true,
      autoGrouped: false,
      decimalDot: false,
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
                const isComposing =
                  'isComposing' in event.nativeEvent &&
                  Boolean(event.nativeEvent.isComposing);
                handleInputChange(
                  event.target.value,
                  event.target.selectionStart,
                  isComposing,
                );
              }}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Backspace') {
                  lastDeleteKeyRef.current = 'backspace';
                } else if (event.key === 'Delete') {
                  lastDeleteKeyRef.current = 'delete';
                } else {
                  lastDeleteKeyRef.current = null;
                }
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
