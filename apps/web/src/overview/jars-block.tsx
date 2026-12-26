/** The budget of the month, as S04 counts it, in one card (ADR-048). */
import type {
  BudgetBucketView,
  BudgetPace,
  BudgetView,
} from '@fintrack/shared';
import { cn, useCopy, useLanguage } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  METHOD_COPY,
  paceText,
  pacePercent,
  percentOf,
} from '../budget/copy.js';
import {
  Bar,
  BlockCard,
  BlockError,
  BlockSkeleton,
  MORE_LINK,
  MoreLinkText,
  type BlockData,
} from './block-parts.js';
import { budgetLeft } from './budget-figures.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  jarState,
  money,
  periodText,
} from './copy.js';
import { jarLook } from './visuals.js';

function BucketRow({
  bucket,
  pace,
  place,
  noIncome,
}: {
  bucket: BudgetBucketView;
  pace: BudgetPace;
  place: number;
  /** There is nothing to take a share of yet. */
  noIncome: boolean;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const { Icon } = jarLook(bucket, place);
  const noLimit = noIncome && bucket.shareBps !== null;
  const paced = bucket.status !== null && !noLimit;
  const warns = paced && bucket.status !== 'on_pace';
  return (
    <li className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-7 flex-none items-center justify-center rounded-icon-sm',
            warns
              ? 'bg-warning-soft text-warning'
              : 'bg-primary-soft text-primary',
          )}
        >
          <Icon className="size-[15px]" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1 truncate text-body font-semibold text-text">
          {bucket.name}
        </span>
        <span
          className="text-caption font-semibold whitespace-nowrap text-text-2 tabular-nums"
          title={`${money(bucket.spent)} / ${money(bucket.limit)}`}
        >
          {compactMoney(bucket.spent < 0n ? 0n : bucket.spent, language)} /{' '}
          {compactMoney(bucket.limit, language)}
        </span>
      </div>
      <Bar
        percent={percentOf(bucket.spent, bucket.limit)}
        fill={warns ? 'bg-warning' : 'bg-primary'}
        pace={paced ? pacePercent(pace) : undefined}
      />
      <span
        className={cn(
          'text-caption font-medium',
          warns ? 'text-warning' : 'text-text-muted',
        )}
      >
        {noLimit
          ? copy.jarNoLimit
          : bucket.status === null
            ? jarState(bucket, pace, language).caption
            : paceText(
                bucket.status,
                bucket.spent,
                bucket.limit,
                bucket.expected,
                language,
              )}
      </span>
    </li>
  );
}

function Summary({ view }: { view: BudgetView }) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const figure = budgetLeft(view);
  if (!figure) return null;
  const { elapsedDays, totalDays } = view.pace;
  return (
    <div className="mt-3.5 flex flex-col gap-2 rounded-[12px] bg-surface-2 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-caption font-medium text-text-muted">
          {copy.spentThisMonth}
        </span>
        <span className="text-small font-bold whitespace-nowrap text-text tabular-nums">
          {compactMoney(figure.spent < 0n ? 0n : figure.spent, language)}{' '}
          <span className="font-medium text-text-muted">
            / {compactMoney(figure.income, language)}
          </span>
        </span>
      </div>
      <Bar
        percent={percentOf(figure.spent, figure.income)}
        fill={figure.state === 'on_pace' ? 'bg-primary' : 'bg-warning'}
      />
      <span className="text-caption font-medium text-text-muted">
        {copy.jarsDays(
          elapsedDays,
          totalDays,
          figure.pace,
          money(figure.perDay),
        )}
      </span>
      {view.income.provisionalFrom ? (
        <span className="text-caption font-medium text-warning">
          {copy.provisionalIncome(view.income.provisionalFrom)}
        </span>
      ) : null}
    </div>
  );
}

export function JarsBlock({
  budget,
  phone,
}: {
  budget: BlockData<BudgetView>;
  phone: boolean;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const view = budget.data;
  const buckets = view?.buckets.filter((each) => each.parentId === null) ?? [];
  const title = view?.plan
    ? copy.jarsPeriod(periodText(view.period, language))
    : copy.jarsTitle;
  const method = view?.plan
    ? METHOD_COPY[language][view.plan.method].name
    : null;
  const link =
    phone && view?.plan?.method === 'jars'
      ? copy.allJars(buckets.length)
      : copy.jarsLink;

  return (
    <BlockCard
      title={title}
      subtitle={method ?? undefined}
      aside={
        view?.plan ? (
          <Link to="/budget" className={MORE_LINK}>
            <MoreLinkText>{link}</MoreLinkText>
          </Link>
        ) : null
      }
    >
      {!view ? (
        budget.failed ? (
          <BlockError message={copy.jarsError} onRetry={budget.retry} />
        ) : (
          <BlockSkeleton label={copy.jarsLoading} />
        )
      ) : !view.plan ? (
        <div className="mt-3 flex flex-col items-start gap-2">
          <span className="text-body font-semibold text-text">
            {copy.noPlanTitle}
          </span>
          <span className="text-small text-text-muted">{copy.noPlanText}</span>
          <Link
            to="/budget"
            className="mt-1 inline-flex h-9.5 items-center rounded-control bg-primary px-3.5 text-small font-semibold text-on-primary outline-hidden focus-visible:shadow-halo-button max-md:h-11"
          >
            {copy.noPlanAction}
          </Link>
        </div>
      ) : buckets.length === 0 ? (
        <p className="mt-3 text-small text-text-muted">{copy.noBuckets}</p>
      ) : (
        <>
          <Summary view={view} />
          <ul className="mt-1 flex flex-col">
            {buckets.map((bucket, place) => (
              <BucketRow
                key={bucket.id}
                bucket={bucket}
                pace={view.pace}
                place={place}
                noIncome={view.income.total === 0n}
              />
            ))}
          </ul>
          {buckets.some((each) => each.status !== null) ? (
            <p className="flex items-center gap-1.5 text-caption font-medium text-text-muted">
              <span
                aria-hidden="true"
                className="h-2.5 w-0.5 rounded-[1px] bg-text opacity-55"
              />
              {copy.paceLegend}
            </p>
          ) : null}
        </>
      )}
    </BlockCard>
  );
}
