import { parseVnMoney, type CategoryKind } from '@fintrack/shared';
import { AmountText, cn } from '@fintrack/ui';
import { useState } from 'react';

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

  if (text === null) {
    return (
      <button
        type="button"
        aria-label={amount === null ? 'Nhập số tiền' : 'Sửa số tiền'}
        onClick={() => setText(amount?.toString() ?? '')}
        className="flex min-h-11 min-w-11 cursor-pointer items-center justify-end rounded-md outline-hidden focus-visible:shadow-button-ring lg:min-h-0"
      >
        {amount === null ? (
          <span className="text-[20px] font-bold text-danger-fg">?</span>
        ) : (
          // S-QuickAdd-Desktop.dc.html:39.
          <AmountText amount={amount} kind={kind} size={20} />
        )}
      </button>
    );
  }

  const isUnreadable = (value: string) =>
    value.trim() !== '' && parseVnMoney(value) === null;
  const unreadable = isUnreadable(text);

  return (
    <input
      autoFocus
      aria-label="Số tiền"
      aria-invalid={unreadable || error !== null || undefined}
      value={text}
      inputMode="text"
      autoComplete="off"
      placeholder="35k"
      onChange={(event) => {
        const value = event.target.value;
        setText(value);
        onChange(parseVnMoney(value), isUnreadable(value));
      }}
      onBlur={() => {
        // An unreadable text stays, with its message.
        if (!unreadable) setText(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !unreadable) setText(null);
      }}
      className={cn(
        'h-11 w-36 rounded-md border-2 border-input bg-card px-3 text-right text-[16px] font-bold text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring',
        (unreadable || error !== null) && 'border-danger-solid',
      )}
    />
  );
}
