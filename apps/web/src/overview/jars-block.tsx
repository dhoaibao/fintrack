/** The jars of the open period, as S04 counts them (S-Overview-Desktop:52-78). */
import type {
  BudgetBucketView,
  BudgetPace,
  BudgetView,
} from '@fintrack/shared';
import { AmountText, Card, buttonVariants, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { METHOD_COPY, percentOf } from '../budget/copy.js';
import {
  BLOCK_TITLE,
  BlockError,
  BlockSkeleton,
  MORE_LINK,
  MoreLinkText,
  type BlockData,
} from './block-parts.js';
import { OVERVIEW_COPY, jarState, periodText } from './copy.js';
import { jarLook } from './visuals.js';

function JarTile({
  bucket,
  pace,
  place,
  phone,
}: {
  bucket: BudgetBucketView;
  pace: BudgetPace;
  place: number;
  phone: boolean;
}) {
  const look = jarLook(bucket, place);
  const state = jarState(bucket, pace);
  const filled = percentOf(bucket.spent, bucket.limit);

  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-lg p-4 lg:p-[18px]',
        phone && 'w-[158px] flex-none snap-start',
        look.tile,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'flex size-10 flex-none items-center justify-center rounded-full bg-card',
            look.text,
          )}
        >
          <look.Icon aria-hidden="true" className="size-5" strokeWidth={2} />
        </span>
        <span className={cn('text-small font-bold tabular-nums', look.text)}>
          {state.percent.toString()}%
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-body-sm font-semibold text-ink-900">
          {bucket.name}
        </span>
        {/* A long amount wraps its line rather than leave the tile. */}
        <AmountText
          amount={state.amount}
          currencyTone="muted-on-tint"
          size={20}
          className="whitespace-normal text-ink-900 [overflow-wrap:anywhere] lg:max-xl:text-legacy-body"
        />
        <span
          className={cn(
            'text-caption font-semibold',
            state.urgent ? 'text-danger-fg' : 'text-ink-600',
          )}
        >
          {state.caption}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-auto h-2.5 overflow-hidden rounded-full bg-card"
      >
        <div
          className={cn('h-full rounded-full', look.bar)}
          style={{ width: `${filled}%` }}
        />
      </div>
    </li>
  );
}

/** On a phone the tiles swipe sideways, two to a page. */
function JarSwipe({
  buckets,
  pace,
}: {
  buckets: readonly BudgetBucketView[];
  pace: BudgetPace;
}) {
  const pages = Math.ceil(buckets.length / 2);
  const [page, setPage] = useState(0);

  return (
    <div className="flex flex-col gap-2.5">
      <ul
        className="-mr-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pr-4 [scrollbar-width:none]"
        onScroll={(event) => {
          const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
          const most = scrollWidth - clientWidth;
          setPage(most > 0 ? Math.round((scrollLeft / most) * (pages - 1)) : 0);
        }}
      >
        {buckets.map((bucket, place) => (
          <JarTile
            key={bucket.id}
            phone
            bucket={bucket}
            pace={pace}
            place={place}
          />
        ))}
      </ul>
      {pages > 1 ? (
        <div
          aria-hidden="true"
          data-testid="jar-dots"
          className="flex justify-center gap-1.5"
        >
          {Array.from({ length: pages }, (_, index) => (
            <span
              key={index}
              className={cn(
                'h-1.5 rounded-full',
                index === Math.min(page, pages - 1)
                  ? 'w-[18px] bg-ink-900'
                  : 'w-1.5 bg-ink-300',
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function titleOf(view: BudgetView | undefined, phone: boolean): string {
  if (!view?.plan) return OVERVIEW_COPY.jarsTitle;
  const method = METHOD_COPY[view.plan.method].name;
  return phone
    ? `${OVERVIEW_COPY.jarsTitle} · ${method}`
    : `${OVERVIEW_COPY.jarsTitle} ${periodText(view.period)} · ${method}`;
}

export function JarsBlock({
  budget,
  phone,
}: {
  budget: BlockData<BudgetView>;
  phone: boolean;
}) {
  const view = budget.data;
  const buckets = view?.buckets.filter((each) => each.parentId === null) ?? [];
  const title = titleOf(view, phone);
  const link = !phone
    ? OVERVIEW_COPY.jarsLink
    : view?.plan?.method === 'jars'
      ? `Cả ${buckets.length} lọ`
      : OVERVIEW_COPY.jarsAll;

  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className={BLOCK_TITLE}>{title}</h2>
        {view?.plan ? (
          <Link to="/budget" className={MORE_LINK}>
            <MoreLinkText>{link}</MoreLinkText>
          </Link>
        ) : null}
      </div>

      {!view ? (
        budget.failed ? (
          <BlockError
            message={OVERVIEW_COPY.jarsError}
            onRetry={budget.retry}
          />
        ) : (
          <BlockSkeleton label={OVERVIEW_COPY.jarsLoading} />
        )
      ) : !view.plan ? (
        <Card className="flex flex-col items-start gap-2 p-5 lg:p-7">
          <span className="text-legacy-body font-bold text-ink-900">
            {OVERVIEW_COPY.noPlanTitle}
          </span>
          <span className="text-body-sm text-ink-600">
            {OVERVIEW_COPY.noPlanText}
          </span>
          <Link
            to="/budget"
            className={cn(buttonVariants({ variant: 'primary' }), 'mt-1 h-11')}
          >
            {OVERVIEW_COPY.noPlanAction}
          </Link>
        </Card>
      ) : buckets.length === 0 ? (
        <Card className="p-5">
          <p className="text-body-sm text-ink-600">{OVERVIEW_COPY.noBuckets}</p>
        </Card>
      ) : phone ? (
        <JarSwipe buckets={buckets} pace={view.pace} />
      ) : (
        <ul
          className="grid gap-5"
          style={{
            // Six to a row as drawn; fewer than three do not stretch over it.
            gridTemplateColumns: `repeat(${Math.min(Math.max(buckets.length, 3), 6)}, minmax(0, 1fr))`,
          }}
        >
          {buckets.map((bucket, place) => (
            <JarTile
              key={bucket.id}
              phone={false}
              bucket={bucket}
              pace={view.pace}
              place={place}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
