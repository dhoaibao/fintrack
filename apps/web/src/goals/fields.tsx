/** The controls that the two goal forms share. */
import { formatVnd, MAX_VND_AMOUNT, parseMoneyField } from '@fintrack/shared';
import { useState } from 'react';
import { ApiRequestError } from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { FORM_COPY } from './form-copy.js';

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
  const amount = parseMoneyField(trimmed);
  return amount === null || amount <= 0n || amount > MAX_VND_AMOUNT
    ? null
    : amount;
}

/**
 * The text of a second amount of a form, which a plain field takes. `stored` is
 * shown formatted, and is kept as it is while the text is untouched, because a
 * zero cannot be read back by a field that takes none.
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
  const copy = FORM_COPY[languageInEffect()];
  if (!(cause instanceof ApiRequestError)) return copy.saveError;
  return cause.code === 'CONFLICT' ? copy.conflict : cause.userMessage;
}
