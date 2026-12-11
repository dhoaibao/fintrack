import { parseQuickMoney, type CategoryKind } from '@fintrack/shared';
import { AmountText, cn, useCopy } from '@fintrack/ui';
import { useState } from 'react';
import { ITEM_COPY } from './copy.js';

/**
 * The amount of an item, which turns into a field when pressed. The item always
 * holds what the field reads as, and no amount when it reads as none, so that a
 * save never takes an amount that is no longer on the screen.
 */
export function AmountField({
  kind,
  amount,
  error,
  onChange,
}: {
  kind: CategoryKind;
  amount: bigint | null;
  /** Why a readable amount cannot be saved. */
  error: string | null;
  /** `unreadable` says that the text is not empty and reads as no amount. */
  onChange: (amount: bigint | null, unreadable: boolean) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const copy = useCopy(ITEM_COPY);

  if (text === null) {
    return (
      <button
        type="button"
        aria-label={amount === null ? copy.enterAmount : copy.editAmount}
        onClick={() => setText(amount?.toString() ?? '')}
        className="flex min-h-11 min-w-11 cursor-pointer items-center justify-end rounded-badge outline-hidden focus-visible:shadow-halo-button md:min-h-0"
      >
        {amount === null ? (
          <span className="text-[16px] leading-[23px] font-bold text-danger">
            ?
          </span>
        ) : (
          <AmountText
            amount={amount}
            kind={kind}
            className="text-[16px] leading-[23px] tracking-[-0.02em]"
          />
        )}
      </button>
    );
  }

  const isUnreadable = (value: string) =>
    value.trim() !== '' && parseQuickMoney(value) === null;
  const unreadable = isUnreadable(text);

  return (
    <input
      autoFocus
      aria-label={copy.amount}
      aria-invalid={unreadable || error !== null || undefined}
      value={text}
      inputMode="text"
      autoComplete="off"
      placeholder="35k"
      onChange={(event) => {
        const value = event.target.value;
        setText(value);
        // As the sentence was read, so "2.5m" holds here too (ADR-091).
        onChange(parseQuickMoney(value), isUnreadable(value));
      }}
      onBlur={() => {
        // An unreadable text stays, with its message.
        if (!unreadable) setText(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !unreadable) setText(null);
      }}
      className={cn(
        'h-11 w-32 rounded-control border border-border bg-surface px-3 text-right text-[16px] font-bold text-text tabular-nums outline-hidden focus:border-primary focus:shadow-halo-field md:h-9',
        (unreadable || error !== null) &&
          'border-danger focus:border-danger focus:shadow-halo-error',
      )}
    />
  );
}
