import {
  formatVnd,
  type Category,
  type Language,
  type Wallet,
} from '@fintrack/shared';
import { Button, Chip, cn, useCopy, useLanguage } from '@fintrack/ui';
import { Tag, Users, Wallet as WalletIcon, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { addDaysToIsoDate } from '../lib/date.js';
import { categoryOption, walletOption } from '../shell/form-overlay.js';
import { CategoryForm } from '../transactions/category-form.js';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';
import { CATEGORY_FORM_COPY } from '../transactions/copy.js';
import { AmountField } from './amount-field.js';
import { DateChip, SelectChip } from './chip-field.js';
import { ITEM_COPY } from './copy.js';
import {
  amountError,
  chooseOption,
  confidenceBadge,
  setAmount,
  setCategory,
  setDate,
  setWallet,
  splitOf,
  type ConfidenceBadge,
  type DraftItem,
} from './draft.js';

const BADGE_TONES: Record<ConfidenceBadge['tone'], string> = {
  certain: 'bg-success-soft text-success',
  likely: 'bg-warning-soft text-warning',
  confirm: 'bg-danger-soft text-danger',
};

/** A part of the card under its own line. */
const SECTION = 'mt-3 flex flex-col border-t border-border pt-3';

export function formatDraftDate(
  date: string,
  today: string,
  language: Language = 'vi',
): string {
  if (date === today) return ITEM_COPY[language].today;
  if (date === addDaysToIsoDate(today, -1))
    return ITEM_COPY[language].yesterday;
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function categoryVisual(category: Category | undefined) {
  return {
    Icon: category ? getCategoryIcon(category.icon) : Tag,
    tint: getCategoryTint(category?.colorToken ?? 'blue'),
  };
}

/** One item of a parse, or one that waits in S03 (ADR-054). */
export function ItemCard({
  workspaceId,
  draft,
  today,
  categories,
  wallets,
  hint,
  onChange,
  onRemove,
  children,
}: {
  /** Null until it is known; a category cannot be created without it. */
  workspaceId: string | null;
  draft: DraftItem;
  today: string;
  categories: readonly Category[];
  wallets: readonly Wallet[];
  /** The line under the options, when this answer is all that is left. */
  hint: string | null;
  onChange: (draft: DraftItem) => void;
  /** Absent for the only item, which cannot be left out. */
  onRemove?: () => void;
  /** A footer under the card, such as the action of a waiting item. */
  children?: ReactNode;
}) {
  // Choosing an option replaces the amount, so the field starts over.
  const [amountVersion, setAmountVersion] = useState(0);
  const [unreadable, setUnreadable] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const categoryChipId = useId();
  const language = useLanguage();
  const copy = useCopy(ITEM_COPY);
  const categoryForm = useCopy(CATEGORY_FORM_COPY);
  const category = categories.find(({ id }) => id === draft.categoryId);
  const { Icon, tint } = categoryVisual(category);
  const title = draft.title ?? category?.name ?? copy.transaction;
  const badge = confidenceBadge(draft, language);
  const split = splitOf(draft);
  const error = unreadable
    ? copy.unreadableAmount
    : amountError(draft, language);
  const { question } = draft.parsed;

  return (
    <li
      aria-label={title}
      className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-3.5 text-text shadow-card"
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-icon',
            tint.bg,
            tint.fg,
          )}
        >
          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-body font-semibold [overflow-wrap:anywhere] text-text">
            {title}
          </span>
          <span className="text-caption leading-[17px] font-medium [overflow-wrap:anywhere] text-text-muted">
            {copy.from(draft.text)}
          </span>
        </div>
        <div className="flex shrink-0 justify-end">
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
        </div>
        {onRemove ? (
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={copy.remove}
            onClick={onRemove}
            className="size-7.5 shrink-0 max-md:size-11 [&_svg]:size-[17px]"
          >
            <X aria-hidden="true" strokeWidth={2} />
          </Button>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-2 text-caption font-semibold [overflow-wrap:anywhere] text-danger"
        >
          {error}
        </p>
      ) : null}

      {/* The rows of a phone stand apart, so that touch areas of 44px do not
          cover each other. */}
      <div className="mt-3 flex flex-wrap gap-1.5 max-md:gap-y-3.5">
        <SelectChip
          id={categoryChipId}
          Icon={Tag}
          label={copy.category}
          placeholder={copy.categoryEmpty}
          value={draft.categoryId}
          options={categories.map((item) => ({
            ...categoryOption(item),
            group: copy.kinds[item.kind],
          }))}
          onChange={(id) => {
            const next = categories.find((item) => item.id === id);
            if (next) onChange(setCategory(draft, next));
          }}
          action={
            workspaceId === null
              ? undefined
              : {
                  label: categoryForm.title,
                  onSelect: () => setCreatingCategory(true),
                }
          }
        />
        <SelectChip
          Icon={WalletIcon}
          label={copy.wallet}
          placeholder={copy.walletEmpty}
          value={draft.walletId}
          options={wallets.map(walletOption)}
          onChange={(id) => onChange(setWallet(draft, id))}
        />
        <DateChip
          label={copy.date}
          today={today}
          value={draft.occurredAt}
          formatValue={(date) => formatDraftDate(date, today, language)}
          onChange={(date) => onChange(setDate(draft, date))}
        />
        {/* Beside the amount it would take the room of the title. */}
        {badge ? (
          <span
            className={cn(
              'ml-auto inline-flex min-h-5.5 items-center self-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap',
              BADGE_TONES[badge.tone],
            )}
          >
            {badge.label}
          </span>
        ) : null}
      </div>

      {split ? (
        <div className={cn(SECTION, 'gap-0.5 text-caption text-text-muted')}>
          <span className="flex items-center gap-1.5 font-semibold text-text-2">
            <Users
              aria-hidden="true"
              className="size-3.25 shrink-0"
              strokeWidth={2}
            />
            {copy.split(split.peopleCount, formatVnd(split.totalAmount))}
          </span>
          <span className="font-medium">{copy.yourShare}</span>
        </div>
      ) : null}

      {question ? (
        <div className={cn(SECTION, 'gap-2')}>
          <span className="text-small font-semibold [overflow-wrap:anywhere] text-text">
            {question.text}
          </span>
          <div
            role="group"
            aria-label={question.text}
            className="flex flex-wrap gap-2"
          >
            {question.options.map((option, index) => (
              <Chip
                // Two options may carry the same label.
                key={index}
                selected={draft.option === index}
                onClick={() => {
                  setAmountVersion((version) => version + 1);
                  setUnreadable(false);
                  onChange(chooseOption(draft, index));
                }}
                // A label can have 60 characters: it wraps inside the card.
                className="h-auto min-h-11 max-w-full justify-center py-1 text-center [overflow-wrap:anywhere] whitespace-normal max-md:after:hidden md:min-h-7.5"
              >
                {option.values.amount != null
                  ? `${option.label} ${formatVnd(option.values.amount)} ₫`
                  : option.label}
              </Chip>
            ))}
          </div>
          {hint ? (
            <span className="text-caption font-medium [overflow-wrap:anywhere] text-text-muted">
              {hint}
            </span>
          ) : null}
        </div>
      ) : null}

      {children ? <div className={cn(SECTION, 'gap-2')}>{children}</div> : null}

      {workspaceId === null ? null : (
        <CategoryForm
          open={creatingCategory}
          onOpenChange={setCreatingCategory}
          returnFocusTo={categoryChipId}
          workspaceId={workspaceId}
          // Of the item, so that the pick leaves its kind as it is.
          kind={draft.kind}
          onCreated={(created) => onChange(setCategory(draft, created))}
        />
      )}
    </li>
  );
}
