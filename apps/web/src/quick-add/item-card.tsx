import { formatVnd, type Category, type Wallet } from '@fintrack/shared';
import { Button, cn } from '@fintrack/ui';
import { Calendar, Tag, Wallet as WalletIcon, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { addDaysToIsoDate } from '../lib/date.js';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';
import { AmountField } from './amount-field.js';
import { DateChip, SelectChip } from './chip-field.js';
import {
  amountError,
  chooseOption,
  confidenceBadge,
  setAmount,
  setCategory,
  setDate,
  setWallet,
  type ConfidenceBadge,
  type DraftItem,
} from './draft.js';

const BADGE_TONES: Record<ConfidenceBadge['tone'], string> = {
  certain: 'bg-success-bg text-success-fg',
  likely: 'bg-warning-bg text-warning-fg',
  confirm: 'bg-danger-bg text-danger-fg',
};

const RINGS: Record<ConfidenceBadge['tone'], string> = {
  certain: '',
  likely: 'ring-2 ring-legacy-warning-border ring-inset',
  confirm: 'ring-2 ring-danger-border ring-inset',
};

const KIND_GROUPS = { expense: 'Chi', income: 'Thu' } as const;

export function formatDraftDate(date: string, today: string): string {
  if (date === today) return 'Hôm nay';
  if (date === addDaysToIsoDate(today, -1)) return 'Hôm qua';
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function categoryVisual(category: Category | undefined) {
  return {
    Icon: category ? getCategoryIcon(category.icon) : Tag,
    tint: getCategoryTint(category?.colorToken ?? 'blue'),
  };
}

export function ItemCard({
  draft,
  today,
  categories,
  wallets,
  hint,
  compact,
  onChange,
  onRemove,
  children,
}: {
  draft: DraftItem;
  today: string;
  categories: readonly Category[];
  wallets: readonly Wallet[];
  /** The line under the options, when this answer is all that is left. */
  hint: string | null;
  /** The mobile layout. */
  compact: boolean;
  onChange: (draft: DraftItem) => void;
  /** Absent for the only item, which cannot be left out. */
  onRemove?: () => void;
  /** A footer under the card, such as the action of a waiting item. */
  children?: ReactNode;
}) {
  // Choosing an option replaces the amount, so the field starts over.
  const [amountVersion, setAmountVersion] = useState(0);
  const [unreadable, setUnreadable] = useState(false);
  const category = categories.find(({ id }) => id === draft.categoryId);
  const { Icon, tint } = categoryVisual(category);
  const title = draft.title ?? category?.name ?? 'Giao dịch';
  const badge = confidenceBadge(draft);
  const error = unreadable
    ? 'Số tiền chưa đúng, ví dụ 35k hoặc 2tr5.'
    : amountError(draft);
  const { question } = draft.parsed;
  // Not on the canvas (ADR-017). On a narrow card it ends the row of chips, so
  // that it takes no room from the title.
  const removeButton = onRemove ? (
    <Button
      variant="secondary"
      size="icon-sm"
      aria-label="Bỏ khoản này"
      onClick={onRemove}
      className={cn(
        'shrink-0 [&_svg]:size-4',
        compact ? 'ml-auto size-11' : 'size-8',
      )}
    >
      <X aria-hidden="true" strokeWidth={2.4} />
    </Button>
  ) : null;

  return (
    // S-QuickAdd-Desktop.dc.html:36-54.
    <li
      aria-label={title}
      className={cn(
        'flex flex-col gap-3 rounded-lg bg-card p-4',
        badge && RINGS[badge.tone],
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            tint.bg,
            tint.fg,
          )}
        >
          <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
        </span>
        <div className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5">
          <span className="truncate text-legacy-body font-bold text-ink-900">
            {title}
          </span>
          <span className="truncate text-small text-ink-500">
            từ “{draft.text}”
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <AmountField
            key={amountVersion}
            kind={draft.kind}
            amount={draft.amount}
            error={error}
            onChange={(amount, isUnreadable) => {
              setUnreadable(isUnreadable);
              onChange(setAmount(draft, amount));
            }}
          />
          {badge ? (
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-full px-3 text-caption font-bold whitespace-nowrap',
                BADGE_TONES[badge.tone],
              )}
            >
              {badge.label}
            </span>
          ) : null}
        </div>
        {compact ? null : removeButton}
      </div>

      {error ? (
        <p
          role="alert"
          className="text-small font-medium [overflow-wrap:anywhere] text-danger-fg"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        <SelectChip
          Icon={Tag}
          label="Danh mục"
          placeholder="Chọn danh mục"
          value={draft.categoryId}
          options={categories.map(({ id, name, kind }) => ({
            id,
            name,
            group: KIND_GROUPS[kind],
          }))}
          onChange={(id) => {
            const next = categories.find((item) => item.id === id);
            if (next) onChange(setCategory(draft, next));
          }}
        />
        <SelectChip
          Icon={WalletIcon}
          label="Ví"
          placeholder="Chọn ví"
          value={draft.walletId}
          options={wallets}
          onChange={(id) => onChange(setWallet(draft, id))}
        />
        <DateChip
          Icon={Calendar}
          label="Ngày"
          value={draft.occurredAt}
          text={formatDraftDate(draft.occurredAt, today)}
          onChange={(date) => onChange(setDate(draft, date))}
        />
        {compact ? removeButton : null}
      </div>

      {question ? (
        <div className="flex flex-col gap-2 border-t-2 border-ink-100 pt-3">
          <span className="text-body-sm font-semibold [overflow-wrap:anywhere] text-ink-900">
            {question.text}
          </span>
          <div
            role="group"
            aria-label={question.text}
            className="flex flex-wrap gap-2"
          >
            {question.options.map((option, index) => (
              <button
                // Two options may carry the same label.
                key={index}
                type="button"
                aria-pressed={draft.option === index}
                onClick={() => {
                  setAmountVersion((version) => version + 1);
                  setUnreadable(false);
                  onChange(chooseOption(draft, index));
                }}
                className={cn(
                  // A label can have 60 characters: it wraps inside the card.
                  'inline-flex min-h-11 max-w-full cursor-pointer items-center justify-center rounded-full px-[18px] py-2 text-center text-body-sm font-bold [overflow-wrap:anywhere] whitespace-normal outline-hidden focus-visible:shadow-button-ring lg:min-h-10',
                  draft.option === index
                    ? 'bg-ink-900 text-card'
                    : 'bg-ink-100 text-ink-900 hover:bg-ink-200',
                )}
              >
                {option.values.amount != null
                  ? `${option.label} ${formatVnd(option.values.amount)} ₫`
                  : option.label}
              </button>
            ))}
          </div>
          {hint ? (
            <span className="text-caption [overflow-wrap:anywhere] text-ink-600">
              {hint}
            </span>
          ) : null}
        </div>
      ) : null}

      {children ? (
        <div className="flex flex-col gap-2 border-t-2 border-ink-100 pt-3">
          {children}
        </div>
      ) : null}
    </li>
  );
}
