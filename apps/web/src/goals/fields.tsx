/** The controls that the two goal forms share. */
import { cn, Input } from '@fintrack/ui';
import { formatVnd, MAX_VND_AMOUNT, parseVnMoney } from '@fintrack/shared';
import { useId, useState, type ReactNode } from 'react';
import { ApiRequestError } from '../lib/api.js';
import { FORM_COPY } from './form-copy.js';

export function SelectField({
  label,
  value,
  error,
  onChange,
  children,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-small font-semibold">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring',
          error && 'border-danger-solid',
        )}
      >
        {children}
      </select>
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-small font-medium text-danger-fg"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * What typed money stands for: null for text that cannot be read. `zero` also
 * reads an empty field and "0" as no money.
 */
export function readAmount(
  text: string,
  options: { zero?: boolean } = {},
): bigint | null {
  const trimmed = text.trim();
  if (options.zero && (trimmed === '' || trimmed === '0')) return 0n;
  const amount = parseVnMoney(trimmed);
  return amount === null || amount <= 0n || amount > MAX_VND_AMOUNT
    ? null
    : amount;
}

/**
 * A smaller amount field than `MoneyInput`, for the second amounts of a form.
 * `stored` is shown formatted, and is kept as it is while the text is untouched,
 * because not every formatted amount can be read back.
 */
export function useAmountText(stored: bigint | null) {
  const [initial] = useState(() => (stored === null ? '' : formatVnd(stored)));
  const [text, setText] = useState(initial);
  return {
    text,
    setText,
    read: (options?: { zero?: boolean }): bigint | null =>
      stored !== null && text === initial ? stored : readAmount(text, options),
  };
}

export function AmountField({
  label,
  text,
  error,
  onChange,
}: {
  label: string;
  text: string;
  error?: string;
  onChange: (text: string) => void;
}) {
  return (
    <Input
      label={label}
      placeholder={FORM_COPY.amountPlaceholder}
      inputMode="text"
      autoComplete="off"
      value={text}
      error={error}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** The errors without that of one field, which the user has just changed. */
export function without(
  errors: Record<string, string>,
  field: string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).filter(([key]) => key !== field),
  );
}

/** The first message for each field that the API refused. */
export function serverErrors(
  cause: unknown,
  messages: Record<string, string>,
): Record<string, string> {
  if (!(cause instanceof ApiRequestError)) return {};
  if (cause.code !== 'VALIDATION_FAILED') return {};
  const errors: Record<string, string> = {};
  for (const detail of cause.details) {
    const path = detail.path.join('.');
    const message = messages[path];
    if (message) errors[path] = message;
  }
  return errors;
}

export function errorMessage(cause: unknown): string {
  if (!(cause instanceof ApiRequestError)) return FORM_COPY.saveError;
  return cause.code === 'CONFLICT' ? FORM_COPY.conflict : cause.userMessage;
}
