/** S04: the plan of the open period, as redesigned (ADR-051). */
import {
  formatVnd,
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
import { Info } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  coverBudgetBucket,
  updateBudgetBucket,
  updateBudgetPlan,
} from '../lib/api.js';
import { NOTICE } from '../shell/form-overlay.js';
import { AutomationBlock } from './automation-block.js';
import { BucketCard, type OnCover, type OnLimit } from './bucket-card.js';
import {
  BUDGET_COPY,
  METHOD_COPY,
  METHOD_ORDER,
  SEGMENT_COLORS,
  daysLeft,
  pacePercent,
  shareLabel,
  shortVnd,
} from './copy.js';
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

function Summary({ view }: { view: BudgetView }) {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const plan = view.plan!;
  const spent = view.spentTotal;
  // What was set aside is not spent, and is not left to spend either.
  const used = spent + view.setAside;
  const left = plan.income > used ? plan.income - used : 0n;
  const days = daysLeft(view.pace);
  const groups = view.buckets.filter(
    (bucket) => bucket.parentId === null && bucket.shareBps !== null,
  );

  return (
    <Card className="flex flex-col gap-4 max-md:p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-small text-text-muted">
            {copy.leftThisPeriod}
          </span>
          <AmountText amount={left} size={30} className="leading-11" />
          <span className="text-caption font-semibold text-primary">
            {copy.perDayLeft(formatVnd(left / BigInt(days)), days)}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-9 gap-y-3 max-md:grid max-md:grid-cols-3 max-md:gap-x-3">
          <Figure label={copy.income} amount={plan.income} />
          <Figure label={copy.spent} amount={spent} />
          {plan.method === 'jars' || plan.method === 'fifty_thirty_twenty' ? (
            <Figure label={copy.setAside} amount={view.setAside} />
          ) : null}
          {plan.method === 'zero_based' ? (
            <Figure label={copy.unassigned} amount={view.unassigned} />
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex h-5.5 items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap',
              plan.status === 'active'
                ? 'bg-success-soft text-success'
                : 'bg-warning-soft text-warning',
            )}
          >
            {plan.status === 'active' ? copy.planActive : copy.planDraft}
          </span>
          <span className="text-caption font-medium text-text-muted">
            {copy.paceDay(
              pacePercent(view.pace),
              view.pace.elapsedDays,
              view.pace.totalDays,
            )}
          </span>
        </div>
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
    </Card>
  );
}

function PaceNote({ view }: { view: BudgetView }) {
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
          {copy.paceTitle}
        </strong>
        <p className="text-small leading-[19px] text-text-2">
          {copy.paceText(
            view.pace.elapsedDays,
            view.pace.totalDays,
            pacePercent(view.pace),
          )}
        </p>
      </div>
    </div>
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
  write,
}: {
  workspaceId: string;
  view: BudgetView;
  write: BudgetWrite;
}) {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const plan = view.plan!;
  const { run, pending, error, notice } = write;
  const [covering, setCovering] = useState<Cover | null>(null);
  const [panel, setPanel] = useState<SettingsPanel | null>(null);
  // What asked for the cover, which gets the focus back while it stands.
  const asked = useRef<Element | null>(null);

  const topLevel = view.buckets.filter((bucket) => bucket.parentId === null);
  const closed = view.closedAt !== null;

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
      <Summary view={view} />
      <PaceNote view={view} />

      {/* An open setting says its own failure. */}
      {error && !panel ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className={cn(NOTICE, 'bg-success-soft text-success')}>
          {notice}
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
              onCover={onCover}
              onLimit={onLimit}
            />
          ))}
        </div>
      ) : null}

      {view.unmapped.length > 0 ? (
        <Card className="flex flex-col gap-1 max-md:p-4">
          <h2 className="text-card-title text-text">{copy.unmappedTitle}</h2>
          <p className="text-small text-text-muted">{copy.unmappedText}</p>
          <ul className="flex flex-col pt-1">
            {view.unmapped.map((line) => (
              <li
                key={line.categoryId}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-border first:border-t-0"
              >
                <span className="text-body text-text">{line.name}</span>
                <span className="text-body font-semibold text-text tabular-nums">
                  {shortVnd(line.spent, language)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div
        className={cn(
          'grid grid-cols-1 items-start gap-3 md:gap-4',
          !closed && 'lg:grid-cols-2',
        )}
      >
        {/* The rules run for the open period; a closed one is only read. */}
        {closed ? null : (
          <AutomationBlock
            workspaceId={workspaceId}
            method={plan.method}
            periodStart={view.period.start}
          />
        )}
        <PlanSettings
          workspaceId={workspaceId}
          view={view}
          write={write}
          panel={panel}
          onPanel={setPanel}
        />
      </div>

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
