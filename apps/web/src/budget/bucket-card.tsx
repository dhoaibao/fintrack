/** A jar of S04 with its envelopes, as S04-BudgetPlan draws it (ADR-051). */
import {
  AmountText,
  Button,
  Card,
  MoneyInput,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import {
  MAX_VND_AMOUNT,
  formatVnd,
  type BudgetBucketView,
  type BudgetView,
} from '@fintrack/shared';
import { createElement, useState } from 'react';
import { jarLook } from '../overview/visuals.js';
import {
  BUDGET_COPY,
  STATUS_COPY,
  STATUS_TONES,
  cardPaceText,
  pacePercent,
  percentOf,
  perDayText,
  shortVnd,
} from './copy.js';

export type OnCover = (
  bucket: BudgetBucketView,
  source: BudgetBucketView,
) => void;
export type OnLimit = (
  bucket: BudgetBucketView,
  limit: bigint,
  expectedLimit: bigint,
) => Promise<boolean>;

const BADGE =
  'inline-flex h-5 flex-none items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap';

const LOOKS = {
  success: {
    tile: 'bg-primary-soft text-primary',
    badge: 'bg-success-soft text-success',
    bar: 'bg-primary',
    line: 'text-text-muted',
  },
  warning: {
    tile: 'bg-warning-soft text-warning',
    badge: 'bg-warning-soft text-warning',
    bar: 'bg-warning',
    line: 'text-warning',
  },
  danger: {
    tile: 'bg-danger-soft text-danger',
    badge: 'bg-danger-soft text-danger',
    bar: 'bg-danger',
    line: 'text-danger',
  },
  saving: {
    tile: 'bg-success-soft text-success',
    badge: 'bg-surface-2 text-text-2',
    bar: 'bg-success',
    line: 'text-text-muted',
  },
  none: {
    tile: 'bg-surface-2 text-text-2',
    badge: 'bg-surface-2 text-text-2',
    bar: 'bg-surface-3',
    line: 'text-text-muted',
  },
} as const;

/** A share of no income: the jar has no limit yet to stand against. */
const hasNoLimit = (view: BudgetView, bucket: BudgetBucketView) =>
  bucket.shareBps !== null && view.income.total === 0n;

function lookOf(view: BudgetView, bucket: BudgetBucketView) {
  if (hasNoLimit(view, bucket)) return LOOKS.none;
  return LOOKS[bucket.status === null ? 'saving' : STATUS_TONES[bucket.status]];
}

function BucketBar({
  view,
  bucket,
  past,
}: {
  view: BudgetView;
  bucket: BudgetBucketView;
  past: boolean;
}) {
  return (
    <div className="relative h-1.5 rounded-full bg-surface-3">
      <div
        className={cn('h-full rounded-full', lookOf(view, bucket).bar)}
        style={{ width: `${percentOf(bucket.spent, bucket.limit)}%` }}
      />
      {bucket.status === null || past || hasNoLimit(view, bucket) ? null : (
        <span
          aria-hidden="true"
          data-testid="pace-tick"
          className="absolute -inset-y-1 w-0.5 rounded-[1px] bg-text opacity-55"
          style={{ left: `${pacePercent(view.pace)}%` }}
        />
      )}
    </div>
  );
}

const LINK =
  'inline-flex min-h-8 w-fit cursor-pointer items-center rounded-badge text-small font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-halo-button max-md:min-h-11';

/** The editor of a limit set by hand, which keeps the limit it opened with. */
function useLimitDraft(bucket: BudgetBucketView) {
  const [editing, setEditing] = useState(false);
  const [base, setBase] = useState(bucket.limit);
  const [limit, setLimit] = useState<bigint | null>(bucket.limit);
  return {
    editing,
    base,
    limit,
    setLimit,
    open() {
      setLimit(bucket.limit);
      setBase(bucket.limit);
      setEditing(true);
    },
    close() {
      setLimit(bucket.limit);
      setEditing(false);
    },
  };
}

function LimitEditor({
  label,
  bucket,
  draft,
  onLimit,
}: {
  label: string;
  bucket: BudgetBucketView;
  draft: ReturnType<typeof useLimitDraft>;
  onLimit: OnLimit;
}) {
  const copy = useCopy(BUDGET_COPY);
  return (
    <div className="flex flex-col gap-2 py-1">
      <MoneyInput
        className="border border-border"
        label={label}
        // A limit moves no money, so it takes no sign.
        kind="transfer"
        value={draft.limit}
        onValueChange={draft.setLimit}
      />
      <div className="flex gap-2 max-md:*:h-11">
        <Button
          size="sm"
          onClick={() => {
            if (draft.limit === null) return;
            void onLimit(bucket, draft.limit, draft.base).then(draft.close);
          }}
        >
          {copy.saveLimit}
        </Button>
        <Button size="sm" variant="secondary" onClick={draft.close}>
          {copy.cancel}
        </Button>
      </div>
    </div>
  );
}

/** The "Khác" of the same parent that an over-plan bucket is covered from. */
function coverSourceOf(
  view: BudgetView,
  bucket: BudgetBucketView,
): BudgetBucketView | undefined {
  return view.buckets.find(
    (item) =>
      item.role === 'other' &&
      item.id !== bucket.id &&
      item.parentId === bucket.parentId,
  );
}

/** Whether a cover is both funded by its source and storable on the target. */
function coverIsOffered(
  bucket: BudgetBucketView,
  source: BudgetBucketView | undefined,
): source is BudgetBucketView {
  if (source === undefined) return false;
  if (bucket.status !== 'over_plan') return false;
  const over = bucket.spent - bucket.limit;
  if (source.limit - source.spent < over) return false;
  // The server refuses a limit it could not store, so no offer is made.
  return bucket.limit + over <= MAX_VND_AMOUNT;
}

/** An envelope under a jar: its own limit, its own pace, and its cover offer. */
function Envelope({
  view,
  child,
  past,
  onCover,
  onLimit,
}: {
  view: BudgetView;
  child: BudgetBucketView;
  past: boolean;
  onCover: OnCover;
  onLimit: OnLimit;
}) {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const draft = useLimitDraft(child);
  const source = coverSourceOf(view, child);

  return (
    <div className="flex flex-col gap-1.5 border-t border-border py-2.5 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-small text-text-2">
          {child.name}
        </span>
        <span className="text-caption font-semibold whitespace-nowrap text-text tabular-nums">
          {shortVnd(child.spent, language)} / {shortVnd(child.limit, language)}
        </span>
      </div>
      <BucketBar view={view} bucket={child} past={past} />
      <span
        className={cn('text-caption font-medium', lookOf(view, child).line)}
      >
        {cardPaceText(
          child.status,
          child.spent,
          child.limit,
          child.expected,
          language,
          past,
        )}
      </span>
      {past ? null : (
        <div className="flex flex-wrap items-center gap-3">
          {coverIsOffered(child, source) ? (
            <button
              type="button"
              className={LINK}
              onClick={() => onCover(child, source)}
            >
              {copy.coverFrom(source.name)}
            </button>
          ) : null}
          <button
            type="button"
            className={LINK}
            onClick={draft.editing ? draft.close : draft.open}
          >
            {draft.editing ? copy.stopEditing : copy.editLimit}
          </button>
        </div>
      )}
      {draft.editing ? (
        <LimitEditor
          label={copy.envelopeLimit}
          bucket={child}
          draft={draft}
          onLimit={onLimit}
        />
      ) : null}
    </div>
  );
}

export function BucketCard({
  view,
  bucket,
  place,
  past,
  onCover,
  onLimit,
}: {
  view: BudgetView;
  bucket: BudgetBucketView;
  /** Its place among the jars, which names its icon when it has no key. */
  place: number;
  /** A month that is over: it has no pace, and its plan is not edited here. */
  past: boolean;
  onCover: OnCover;
  onLimit: OnLimit;
}) {
  const copy = useCopy(BUDGET_COPY);
  const statuses = useCopy(STATUS_COPY);
  const language = useLanguage();
  const draft = useLimitDraft(bucket);
  const noLimit = hasNoLimit(view, bucket);
  const look = lookOf(view, bucket);
  const envelopes = view.buckets.filter((item) => item.parentId === bucket.id);
  // Picked per jar, so it is an element and not a component made in render.
  const icon = createElement(jarLook(bucket, place).Icon, {
    'aria-hidden': true,
    className: 'size-[17px]',
    strokeWidth: 2,
  });

  return (
    <Card
      padding="none"
      className="flex min-w-0 flex-col p-4.5"
      data-bucket-key={bucket.key ?? undefined}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            'flex size-8 flex-none items-center justify-center rounded-control',
            look.tile,
          )}
        >
          {icon}
        </span>
        <h2 className="min-w-0 flex-1 truncate text-card-title text-text">
          {bucket.name}
        </h2>
        <span className={cn(BADGE, look.badge)}>
          {noLimit
            ? copy.noLimit
            : bucket.status === null
              ? copy.saving
              : past && bucket.status !== 'over_plan'
                ? copy.withinPlan
                : statuses[bucket.status]}
        </span>
      </div>

      <div className="mt-3.5 mb-2.5 flex flex-wrap items-baseline gap-1.5">
        <AmountText
          amount={bucket.spent}
          size={20}
          className="leading-[29px]"
        />
        {noLimit ? null : (
          <span className="text-small text-text-muted tabular-nums">
            / {formatVnd(bucket.limit)} ₫
          </span>
        )}
      </div>

      <BucketBar view={view} bucket={bucket} past={past} />

      <div className="mt-2.5 flex flex-wrap justify-between gap-x-3 text-caption font-medium">
        <span className={look.line}>
          {noLimit
            ? copy.noLimitText
            : cardPaceText(
                bucket.status,
                bucket.spent,
                bucket.limit,
                bucket.expected,
                language,
                past,
              )}
        </span>
        {bucket.status === null || past || noLimit ? null : (
          <span className="text-text-muted tabular-nums">
            {perDayText(bucket.limit, bucket.spent, view.pace, language)}
          </span>
        )}
      </div>

      {envelopes.length > 0 ? (
        <div className="mt-3 flex flex-col border-t border-border">
          {envelopes.map((child) => (
            <Envelope
              key={child.id}
              view={view}
              child={child}
              past={past}
              onCover={onCover}
              onLimit={onLimit}
            />
          ))}
        </div>
      ) : null}

      {bucket.shareBps === null && !past ? (
        <div className="mt-auto flex flex-col pt-2.5">
          <div className="border-t border-border pt-1.5">
            {draft.editing ? (
              <LimitEditor
                label={copy.newLimit}
                bucket={bucket}
                draft={draft}
                onLimit={onLimit}
              />
            ) : (
              <button type="button" className={LINK} onClick={draft.open}>
                {copy.editLimit}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
