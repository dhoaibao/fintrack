/**
 * "Lọc" of S03: it narrows the rows of the loaded month by category, wallet,
 * and amount, with the filters that apply listed under the toolbar (ADR-049).
 */
import {
  formatVnd,
  type Category,
  type TransactionDay,
  type Wallet,
} from '@fintrack/shared';
import {
  AppliedFilters,
  FilterAmountRange,
  FilterChips,
  FilterOption,
  FilterPopover,
  FilterSection,
  cn,
  useCopy,
  type AppliedFilter,
} from '@fintrack/ui';
import { useMemo, useState } from 'react';
import { pickableWallets } from '../lib/wallets.js';
import { getCategoryIcon, getCategoryTint } from './category-visuals.js';
import { ROW_FILTER_COPY } from './copy.js';
import {
  NO_FILTER,
  filterDays,
  summarizeMonthDays,
  type RowFilter,
} from './transaction-helpers.js';

/** The categories listed before "Xem thêm". */
const SHOWN_CATEGORIES = 5;

interface Names {
  categoryById: ReadonlyMap<string, Category>;
  wallets: readonly Wallet[];
}

/** The categories of the month's rows, the most used first. */
function categoryCounts(days: readonly TransactionDay[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const day of days) {
    for (const tx of day.transactions) {
      if (tx.kind === 'transfer' || !tx.categoryId) continue;
      counts.set(tx.categoryId, (counts.get(tx.categoryId) ?? 0) + 1);
    }
  }
  return new Map([...counts].sort((a, b) => b[1] - a[1]));
}

export function RowFilterButton({
  days,
  value,
  onChange,
  categoryById,
  wallets,
}: Names & {
  /** The whole month, which the counts are of. */
  days: readonly TransactionDay[];
  value: RowFilter;
  onChange: (value: RowFilter) => void;
}) {
  const copy = useCopy(ROW_FILTER_COPY);
  const [draft, setDraft] = useState(value);
  const [allCategories, setAllCategories] = useState(false);
  const counts = useMemo(() => categoryCounts(days), [days]);
  const matching = summarizeMonthDays(filterDays(days, draft)).totalCount;

  // A checked category stays listed in a month that has no row of it.
  const listed = [
    ...counts.keys(),
    ...draft.categories.filter((id) => !counts.has(id)),
  ];
  const shown = listed.filter(
    (id, place) =>
      allCategories ||
      place < SHOWN_CATEGORIES ||
      draft.categories.includes(id),
  );
  const rest = listed.length - shown.length;

  return (
    <FilterPopover
      count={
        appliedFilters(value, onChange, { categoryById, wallets }, copy).length
      }
      applyLabel={copy.apply(matching)}
      onApply={() => onChange(draft)}
      onClear={() => setDraft(NO_FILTER)}
      onOpenChange={(open) => {
        if (!open) return;
        setDraft(value);
        setAllCategories(false);
      }}
    >
      {listed.length > 0 ? (
        <FilterSection
          heading={copy.category}
          more={
            rest > 0
              ? {
                  label: copy.moreCategories(rest),
                  onClick: () => setAllCategories(true),
                }
              : undefined
          }
        >
          {shown.map((id) => {
            const category = categoryById.get(id);
            const Icon = getCategoryIcon(category?.icon ?? '');
            const tint = getCategoryTint(category?.colorToken ?? 'blue');
            return (
              <FilterOption
                key={id}
                count={counts.get(id) ?? 0}
                checked={draft.categories.includes(id)}
                onCheckedChange={(checked) =>
                  setDraft({
                    ...draft,
                    categories: checked
                      ? [...draft.categories, id]
                      : draft.categories.filter((each) => each !== id),
                  })
                }
                leading={
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-6 flex-none items-center justify-center rounded-icon-sm',
                      tint.bg,
                      tint.fg,
                    )}
                  >
                    <Icon className="size-3.5" strokeWidth={2} />
                  </span>
                }
              >
                {category?.name ?? copy.other}
              </FilterOption>
            );
          })}
        </FilterSection>
      ) : null}
      <FilterSection heading={copy.wallet}>
        <FilterChips
          allLabel={copy.all}
          // An archived wallet is listed only while it is chosen.
          options={pickableWallets(
            wallets,
            ...value.wallets,
            ...draft.wallets,
          ).map((wallet) => ({
            value: wallet.id,
            label: wallet.name,
          }))}
          value={draft.wallets}
          onValueChange={(next) => setDraft({ ...draft, wallets: next })}
        />
      </FilterSection>
      <FilterSection heading={copy.amount}>
        <FilterAmountRange
          value={draft.amount}
          onValueChange={(amount) => setDraft({ ...draft, amount })}
        />
      </FilterSection>
    </FilterPopover>
  );
}

/** One entry for each section that narrows the rows. */
function appliedFilters(
  value: RowFilter,
  onChange: (value: RowFilter) => void,
  { categoryById, wallets }: Names,
  copy: (typeof ROW_FILTER_COPY)['vi'],
): AppliedFilter[] {
  const filters: AppliedFilter[] = [];
  if (value.categories.length > 0) {
    filters.push({
      key: 'categories',
      label: value.categories
        .map((id) => categoryById.get(id)?.name ?? copy.other)
        .join(', '),
      onRemove: () => onChange({ ...value, categories: [] }),
    });
  }
  if (value.wallets.length > 0) {
    filters.push({
      key: 'wallets',
      label: value.wallets
        .map(
          (id) =>
            wallets.find((wallet) => wallet.id === id)?.name ?? copy.wallet,
        )
        .join(', '),
      onRemove: () => onChange({ ...value, wallets: [] }),
    });
  }
  const { min, max } = value.amount;
  if (min !== null || max !== null) {
    filters.push({
      key: 'amount',
      label: [
        min === null ? null : copy.from(formatVnd(min)),
        max === null ? null : copy.upTo(formatVnd(max)),
      ]
        .filter(Boolean)
        .join(' · '),
      onRemove: () => onChange({ ...value, amount: NO_FILTER.amount }),
    });
  }
  return filters;
}

export function RowFilterChips({
  value,
  onChange,
  ...names
}: Names & { value: RowFilter; onChange: (value: RowFilter) => void }) {
  const copy = useCopy(ROW_FILTER_COPY);
  return (
    <AppliedFilters
      filters={appliedFilters(value, onChange, names, copy)}
      onClearAll={() => onChange(NO_FILTER)}
    />
  );
}
