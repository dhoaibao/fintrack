/** Spending by category: one bar of parts, and a row for each (ADR-048). */
import type { Category, OverviewInsights } from '@fintrack/shared';
import { AmountText, cn, useCopy, useLanguage } from '@fintrack/ui';
import { ArrowUpRight, Tag } from 'lucide-react';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';
import { formatMonthChipLabel } from '../lib/date.js';
import {
  Badge,
  BlockCard,
  BlockError,
  BlockSkeleton,
  type BlockData,
} from './block-parts.js';
import {
  OVERVIEW_COPY,
  categoryRise,
  money,
  sharePercent,
  spendingChange,
} from './copy.js';
import {
  TINT_BARS,
  categoryColors,
  categorySegments,
  weight,
  type Segment,
} from './visuals.js';

/** A part takes the tint of its category; the rest of them stays gray. */
function lookOf(segment: Segment, categories: readonly Category[]) {
  const category = categories.find((each) => each.id === segment.key);
  if (!category) {
    return {
      Icon: Tag,
      box: 'bg-surface-2 text-text-2',
      bar: 'bg-text-muted',
    };
  }
  const tint = getCategoryTint(category.colorToken);
  return {
    Icon: getCategoryIcon(category.icon),
    box: cn(tint.bg, tint.fg),
    bar: TINT_BARS[category.colorToken],
  };
}

export function CategoryBar({
  insights,
  categories,
}: {
  insights: OverviewInsights;
  categories: readonly Category[];
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const { total } = insights.spending;
  const segments = categorySegments(
    insights.spending.categories,
    categoryColors(categories),
    language,
  );
  if (segments.length === 0) return null;
  return (
    <span
      role="img"
      aria-label={`${copy.categoriesTitle}: ${segments
        .map((each) => `${each.name} ${sharePercent(each.amount, total)}%`)
        .join(', ')}`}
      className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full"
    >
      {segments.map((each) => (
        <span
          key={each.key}
          data-segment={each.name}
          className={cn('h-full min-w-1', lookOf(each, categories).bar)}
          style={{ flex: `${weight(each.amount, total)} 1 0` }}
        />
      ))}
    </span>
  );
}

function Breakdown({
  insights,
  categories,
}: {
  insights: OverviewInsights;
  categories: readonly Category[];
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const { total, previousTotal } = insights.spending;
  const segments = categorySegments(
    insights.spending.categories,
    categoryColors(categories),
    language,
  );
  const change = spendingChange(total, previousTotal, insights.month, language);
  const rise = categoryRise(
    insights.spending.categories,
    insights.month,
    language,
  );
  if (segments.length === 0) {
    return (
      <p className="py-4 text-center text-small text-text-muted">
        {copy.categoriesEmpty}
      </p>
    );
  }
  return (
    <div className="mt-3.5 flex flex-col gap-2">
      {change ? (
        // Spending is never red: a rise is plain, a fall is good.
        <span className="self-start">
          <Badge tone={change.lower ? 'success' : 'plain'}>{change.text}</Badge>
        </span>
      ) : null}
      <CategoryBar insights={insights} categories={categories} />
      <ul className="flex flex-col">
        {segments.map((each) => {
          const look = lookOf(each, categories);
          return (
            <li
              key={each.key}
              className="flex min-h-11 items-center gap-2.5 border-t border-border first:border-t-0"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7.5 flex-none items-center justify-center rounded-control',
                  look.box,
                )}
              >
                <look.Icon className="size-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1 truncate text-body font-semibold text-text">
                {each.name}
              </span>
              <span className="text-caption font-semibold text-text-muted tabular-nums">
                {sharePercent(each.amount, total).toString()}%
              </span>
              <AmountText
                amount={each.amount}
                className="w-24 text-right text-small leading-[19px] font-semibold"
              />
            </li>
          );
        })}
      </ul>
      {rise ? (
        <p className="flex items-center gap-2 rounded-icon bg-surface-2 px-3 py-2.5 text-caption font-medium text-text-2">
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 flex-none text-warning"
            strokeWidth={2.2}
          />
          <span className="min-w-0">
            <span className="font-semibold text-text">{rise.name}</span>
            {rise.rest}
          </span>
        </p>
      ) : null}
    </div>
  );
}

export function CategoriesBody({
  insights,
  categories,
}: {
  insights: BlockData<OverviewInsights>;
  /** The whole list, which the colors come from; undefined while loading. */
  categories: BlockData<readonly Category[]>;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  if (insights.data && categories.data) {
    return <Breakdown insights={insights.data} categories={categories.data} />;
  }
  const failed =
    (!insights.data && insights.failed) ||
    (!categories.data && categories.failed);
  return failed ? (
    <BlockError
      message={copy.categoriesError}
      onRetry={() => {
        if (!insights.data) insights.retry();
        if (!categories.data) categories.retry();
      }}
    />
  ) : (
    <BlockSkeleton label={copy.categoriesLoading} />
  );
}

export function CategoriesCard({
  insights,
  categories,
}: {
  insights: BlockData<OverviewInsights>;
  categories: BlockData<readonly Category[]>;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const read = insights.data;
  return (
    <BlockCard
      title={copy.categoriesTitle}
      subtitle={
        read
          ? `${formatMonthChipLabel(read.month, language)} · ${money(read.spending.total)}`
          : undefined
      }
    >
      <CategoriesBody insights={insights} categories={categories} />
    </BlockCard>
  );
}
