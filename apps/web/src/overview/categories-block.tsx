/** Spending by category as one segmented bar (F06, S-Overview-Desktop:99-101). */
import type { Category, OverviewInsights } from '@fintrack/shared';
import { AmountText, cn } from '@fintrack/ui';
import { useState } from 'react';
import { BlockError, BlockSkeleton, type BlockData } from './block-parts.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  money,
  sharePercent,
  spendingChange,
} from './copy.js';
import { categoryColors, categorySegments, weight } from './visuals.js';

export function monthTitle(month: string | undefined): string {
  return month
    ? `${OVERVIEW_COPY.categoriesTitle} · tháng ${Number(month.slice(5))}`
    : OVERVIEW_COPY.categoriesTitle;
}

function Breakdown({
  insights,
  categories,
  withTotal,
}: {
  insights: OverviewInsights;
  categories: readonly Category[];
  withTotal: boolean;
}) {
  const { total, previousTotal } = insights.spending;
  const segments = categorySegments(
    insights.spending.categories,
    categoryColors(categories),
  );
  const [picked, setPicked] = useState<string | null>(null);
  const active = segments.find((each) => each.key === picked) ?? segments[0];
  const change = spendingChange(total, previousTotal, insights.month);

  // Two columns of names only where the block itself is wide enough.
  return (
    <div className="@container flex flex-col gap-4.5">
      {/* The key number comes before the graphic (F06). */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {withTotal ? (
          <AmountText amount={total} size={30} className="text-ink-900" />
        ) : null}
        {change ? (
          // Spending is never red: a rise is plain, a fall is good.
          <span
            className={cn(
              'inline-flex h-7 items-center rounded-full px-3 text-small font-bold whitespace-nowrap',
              change.lower
                ? 'bg-success-bg text-success-fg'
                : 'bg-ink-100 text-ink-900',
            )}
          >
            {change.text}
          </span>
        ) : null}
      </div>

      {active ? (
        <>
          <div className="flex flex-col gap-3">
            <div className="flex h-10 max-w-full items-center gap-2 self-start rounded-full bg-ink-900 px-3.5 text-small text-card">
              <span
                aria-hidden="true"
                className={cn('size-2 flex-none rounded-full', active.color)}
              />
              <span className="truncate font-semibold text-ink-300">
                {active.name}
              </span>
              <strong className="font-bold whitespace-nowrap tabular-nums">
                {money(active.amount)} ·{' '}
                {sharePercent(active.amount, total).toString()}%
              </strong>
            </div>
            <div
              role="img"
              aria-label={`${OVERVIEW_COPY.categoriesTitle}: ${segments
                .map(
                  (each) => `${each.name} ${sharePercent(each.amount, total)}%`,
                )
                .join(', ')}`}
              className="flex h-7 gap-1"
            >
              {segments.map((each) => (
                <div
                  key={each.key}
                  data-segment={each.name}
                  onMouseEnter={() => setPicked(each.key)}
                  onClick={() => setPicked(each.key)}
                  className={cn('h-full min-w-3 rounded-xs', each.color)}
                  style={{ flex: `${weight(each.amount, total)} 1 0` }}
                />
              ))}
            </div>
          </div>

          {/* Every part has its name in words, so no colour stands alone. */}
          <ul className="grid grid-cols-1 gap-x-4 gap-y-0.5 @[400px]:grid-cols-2">
            {segments.map((each) => (
              <li key={each.key}>
                <button
                  type="button"
                  aria-pressed={each.key === active.key}
                  onClick={() => setPicked(each.key)}
                  onFocus={() => setPicked(each.key)}
                  onMouseEnter={() => setPicked(each.key)}
                  className={cn(
                    'flex min-h-11 w-full cursor-pointer lg:min-h-9 items-center gap-2 rounded-full px-2.5 text-left outline-hidden focus-visible:shadow-button-ring',
                    each.key === active.key && 'bg-ink-100',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-2.5 flex-none rounded-full',
                      each.color,
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate text-body-sm font-semibold text-ink-900">
                    {each.name}
                  </span>
                  <span className="text-body-sm font-bold whitespace-nowrap text-ink-900 tabular-nums">
                    {compactMoney(each.amount)}
                  </span>
                  <span className="w-8 text-right text-small font-semibold text-ink-500 tabular-nums">
                    {sharePercent(each.amount, total).toString()}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="py-4 text-center text-body-sm text-ink-600">
          {OVERVIEW_COPY.categoriesEmpty}
        </p>
      )}
    </div>
  );
}

export function CategoriesBody({
  insights,
  categories,
  withTotal = true,
}: {
  insights: BlockData<OverviewInsights>;
  /** The whole list, which the colours come from; undefined while loading. */
  categories: BlockData<readonly Category[]>;
  /** The phone row already says the total above its opened block. */
  withTotal?: boolean;
}) {
  if (insights.data && categories.data) {
    return (
      <Breakdown
        insights={insights.data}
        categories={categories.data}
        withTotal={withTotal}
      />
    );
  }
  const failed =
    (!insights.data && insights.failed) ||
    (!categories.data && categories.failed);
  return failed ? (
    <BlockError
      message={OVERVIEW_COPY.categoriesError}
      onRetry={() => {
        if (!insights.data) insights.retry();
        if (!categories.data) categories.retry();
      }}
      className="p-3"
    />
  ) : (
    <BlockSkeleton label={OVERVIEW_COPY.categoriesLoading} />
  );
}
