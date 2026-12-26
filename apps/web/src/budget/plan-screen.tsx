/** S04: the plan in one calendar month (ADR-051, ADR-105). */
import {
  formatVnd,
  monthOf,
  type BudgetBucketView,
  type BudgetMethod,
  type BudgetView,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogTitle,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { ChevronRight, Info } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  coverBudgetBucket,
  updateBudgetBucket,
  updateBudgetPlan,
} from '../lib/api.js';
import { NOTICE } from '../shell/form-overlay.js';
import { BucketCard, type OnCover, type OnLimit } from './bucket-card.js';
import { CategoryCard } from './category-card.js';
import {
  BUDGET_COPY,
  METHOD_COPY,
  METHOD_ORDER,
  SEGMENT_COLORS,
  daysLeft,
  monthName,
  pacePercent,
  shareLabel,
  shortVnd,
} from './copy.js';
import { IncomeCard } from './income-card.js';
import { PlanSettings, type SettingsPanel } from './plan-settings.js';
import type { BudgetWrite } from './queries.js';

/**
 * The four methods as one switch in the look of a segmented control. They stay
 * buttons, each with its own Tab stop: a press writes the plan, so arrow keys
 * must not step through them.
 */
export function MethodSwitch({
  workspaceId,
  method,
  disabled,
  write,
}: {
  workspaceId: string | undefined;
  /** Null until the plan is read. */
  method: BudgetMethod | null;
  disabled: boolean;
  write: BudgetWrite;
}) {
  const copy = useCopy(BUDGET_COPY);
  const methods = useCopy(METHOD_COPY);
  return (
    <div className="max-w-full overflow-x-auto max-md:-mx-4 max-md:px-4 max-md:py-1.5">
      <div
        role="group"
        aria-label={copy.methods}
        className="inline-flex gap-0.5 rounded-control bg-surface-2 p-0.75"
      >
        {METHOD_ORDER.map((each) => (
          <button
            key={each}
            type="button"
            disabled={disabled}
            aria-pressed={each === method}
            onClick={() => {
              if (each === method || !workspaceId) return;
              void write.run(() =>
                updateBudgetPlan(workspaceId, { method: each }),
              );
            }}
            className={cn(
              'relative inline-flex h-7 cursor-pointer items-center rounded-segment px-2.5 text-caption font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
              each === method
                ? 'bg-surface text-text shadow-segment'
                : 'text-text-muted',
            )}
          >
            {methods[each].name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Figure({ label, amount }: { label: string; amount: bigint }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-small whitespace-nowrap text-text-muted">
        {label}
      </span>
      <AmountText
        amount={amount}
        size={18}
        className="max-md:text-body max-md:leading-5"
      />
    </div>
  );
}

function Summary({ view, past }: { view: BudgetView; past: boolean }) {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const plan = view.plan!;
  const spent = view.spentTotal;
  // What was set aside is not spent, and is not left to spend either.
  const used = spent + view.setAside;
  const income = view.income.total;
  const left = income > used ? income - used : 0n;
  const days = daysLeft(view.pace);
  const groups = view.buckets.filter(
    (bucket) => bucket.parentId === null && bucket.shareBps !== null,
  );

  return (
    <Card className="flex flex-col gap-4 max-md:p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-small text-text-muted">
            {past
              ? copy.leftIn(monthName(monthOf(view.period.start), language))
              : copy.leftThisMonth}
          </span>
          <AmountText amount={left} size={30} className="leading-11" />
          {past ? null : (
            <span className="text-caption font-semibold text-primary">
              {copy.perDayLeft(formatVnd(left / BigInt(days)), days)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-9 gap-y-3 max-md:grid max-md:grid-cols-3 max-md:gap-x-3">
          <Figure label={copy.income} amount={income} />
          <Figure label={copy.spent} amount={spent} />
          {plan.method === 'jars' || plan.method === 'fifty_thirty_twenty' ? (
            <Figure label={copy.setAside} amount={view.setAside} />
          ) : null}
          {plan.method === 'zero_based' ? (
            view.unassigned < 0n ? (
              <Figure label={copy.overAssigned} amount={-view.unassigned} />
            ) : (
              <Figure label={copy.unassigned} amount={view.unassigned} />
            )
          ) : null}
        </div>
      </div>

      {past && groups.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          {past ? null : (
            <span className="text-caption font-medium text-text-muted">
              {copy.paceDay(
                pacePercent(view.pace),
                view.pace.elapsedDays,
                view.pace.totalDays,
              )}
            </span>
          )}
          {groups.length > 0 ? (
            <>
              <div aria-hidden="true" className="flex gap-0.75">
                {groups.map((group, index) => (
                  <div
                    key={group.id}
                    className={cn(
                      'h-2.5 rounded-[3px]',
                      SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    )}
                    style={{ flex: `${group.shareBps ?? 0} 1 0` }}
                  />
                ))}
              </div>
              {/* Named below rather than under each part: a 5% part holds no words. */}
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {groups.map((group, index) => (
                  <li
                    key={group.id}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-2 flex-none rounded-[3px]',
                        SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                      )}
                    />
                    <span className="text-caption font-medium text-text-muted">
                      <span className="font-semibold text-text">
                        {group.name}
                      </span>{' '}
                      {shareLabel(group.shareBps ?? 0)} ·{' '}
                      {shortVnd(group.limit, language)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      )}
    </Card>
  );
}

/** What the pace is today, or that the figures of a past month are recomputed. */
function MonthNote({ view, past }: { view: BudgetView; past: boolean }) {
  const copy = useCopy(BUDGET_COPY);
  return (
    <div className="flex items-start gap-3 rounded-notice border border-primary/30 bg-primary-soft px-4 py-3.5">
      <span
        aria-hidden="true"
        className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-primary"
      >
        <Info className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <strong className="text-body font-semibold text-text">
          {past ? copy.pastTitle : copy.paceTitle}
        </strong>
        <p className="text-small leading-[19px] text-text-2">
          {past
            ? copy.pastText
            : copy.paceText(
                view.pace.elapsedDays,
                view.pace.totalDays,
                pacePercent(view.pace),
              )}
        </p>
      </div>
    </div>
  );
}

/** The way from the summary to the categories whose spending is in no jar. */
function WaitingLine({
  view,
  onOpen,
}: {
  view: BudgetView;
  onOpen: () => void;
}) {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  if (view.unmapped.length === 0) return null;
  const spent = view.unmapped.reduce((sum, line) => sum + line.spent, 0n);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-notice bg-warning-soft px-4 py-2.5 text-left text-small font-semibold text-warning outline-hidden focus-visible:shadow-halo-button"
    >
      {copy.waitingLine(view.unmapped.length, shortVnd(spent, language))}
      <ChevronRight aria-hidden="true" className="size-4 flex-none" />
    </button>
  );
}

interface Cover {
  bucket: BudgetBucketView;
  source: BudgetBucketView;
  amount: bigint;
  periodStart: string;
  revision: number;
}

export function PlanScreen({
  workspaceId,
  view,
  month,
  write,
}: {
  workspaceId: string;
  view: BudgetView;
  /** The earlier month that `view` holds; null for the current one. */
  month: string | null;
  write: BudgetWrite;
}) {
  const copy = useCopy(BUDGET_COPY);
  const plan = view.plan!;
  const { run, pending, error } = write;
  const [covering, setCovering] = useState<Cover | null>(null);
  const [panel, setPanel] = useState<SettingsPanel | null>(null);
  // What asked for the cover, which gets the focus back while it stands.
  const asked = useRef<Element | null>(null);

  const topLevel = view.buckets.filter((bucket) => bucket.parentId === null);
  const past = month !== null;
  const categories = useRef<HTMLHeadingElement>(null);

  const onCover: OnCover = (bucket, source) => {
    asked.current = document.activeElement;
    setCovering({
      bucket,
      source,
      amount: bucket.spent - bucket.limit,
      periodStart: view.period.start,
      revision: plan.revision,
    });
  };
  const onLimit: OnLimit = async (bucket, limit, expectedLimit) => {
    const next = await run(() =>
      updateBudgetBucket(workspaceId, bucket.id, { limit, expectedLimit }),
    );
    return next !== null;
  };

  return (
    <>
      <Summary view={view} past={past} />
      <WaitingLine
        view={view}
        onOpen={() => {
          // Not every DOM has scrollIntoView.
          categories.current?.scrollIntoView?.({ block: 'start' });
          categories.current?.focus({ preventScroll: true });
        }}
      />
      <MonthNote view={view} past={past} />

      {/* An open setting says its own failure. */}
      {error && !panel ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          {error}
        </p>
      ) : null}
      {/* Envelopes and zero-based start with none. */}
      {topLevel.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {topLevel.map((bucket, place) => (
            <BucketCard
              key={bucket.id}
              view={view}
              bucket={bucket}
              place={place}
              past={past}
              onCover={onCover}
              onLimit={onLimit}
            />
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-3 md:gap-4 lg:grid-cols-2">
        <IncomeCard workspaceId={workspaceId} view={view} month={month} />
        <CategoryCard
          workspaceId={workspaceId}
          view={view}
          month={month}
          headingRef={categories}
        />
      </div>
      {past ? null : (
        <PlanSettings
          workspaceId={workspaceId}
          view={view}
          write={write}
          panel={panel}
          onPanel={setPanel}
        />
      )}

      <Dialog
        open={covering !== null}
        onOpenChange={(open) => {
          if (!open) setCovering(null);
        }}
      >
        {covering ? (
          <DialogContent
            alert
            onCloseAutoFocus={(event) => {
              const target = asked.current;
              if (!(target instanceof HTMLElement) || !target.isConnected) {
                return;
              }
              event.preventDefault();
              target.focus();
            }}
          >
            <DialogTitle className="break-words">
              {copy.coverTitle(
                covering.amount,
                covering.bucket.name,
                covering.source.name,
              )}
            </DialogTitle>
            <DialogDescription>{copy.coverText}</DialogDescription>
            <DialogActions className="max-md:*:h-11">
              <DialogCancel asChild>
                <Button variant="secondary">{copy.cancel}</Button>
              </DialogCancel>
              <Button
                loading={pending}
                onClick={() => {
                  const request = covering;
                  void run(() =>
                    coverBudgetBucket(workspaceId, {
                      expectedRevision: request.revision,
                      bucketId: request.bucket.id,
                      sourceBucketId: request.source.id,
                      periodStart: request.periodStart,
                      amount: request.amount,
                      expectedBucketLimit: request.bucket.limit,
                      expectedSourceLimit: request.source.limit,
                    }),
                  );
                  setCovering(null);
                }}
              >
                {copy.coverConfirm}
              </Button>
            </DialogActions>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
