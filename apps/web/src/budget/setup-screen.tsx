import {
  allocate,
  formatVnd,
  presetBuckets,
  type BudgetMethod,
  type BudgetView,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { useState } from 'react';
import { setupBudget } from '../lib/api.js';
import { NOTICE } from '../shell/form-overlay.js';
import {
  METHOD_COPY,
  METHOD_ORDER,
  SEGMENT_COLORS,
  shareLabel,
} from './copy.js';
import { SETUP_COPY } from './form-copy.js';
import { IncomeCard } from './income-card.js';
import type { BudgetWrite } from './queries.js';

/**
 * What S08 holds while the workspace has no plan: the method alone (ADR-105).
 * The page keeps it, as its header holds the start button.
 */
export function useSetup() {
  const [method, setMethod] = useState<BudgetMethod>('jars');
  return { method, setMethod };
}

export type Setup = ReturnType<typeof useSetup>;

/** "Bắt đầu với …": in the header from 768px, full width on a phone. */
export function StartButton({
  workspaceId,
  setup,
  write,
  phone,
}: {
  workspaceId: string;
  setup: Setup;
  write: BudgetWrite;
  phone: boolean;
}) {
  const copy = useCopy(SETUP_COPY);
  const methods = useCopy(METHOD_COPY);
  const { method } = setup;
  return (
    <Button
      size={phone ? 'lg' : 'md'}
      className={phone ? 'w-full shadow-overlay' : undefined}
      loading={write.pending}
      disabled={write.pending}
      onClick={() => void write.run(() => setupBudget(workspaceId, { method }))}
    >
      {copy.startWith(methods[method].name)}
    </Button>
  );
}

/**
 * S08: the workspace has no plan yet, so it picks a method. The income is what
 * the month recorded, less what is unticked here, and the split is shown before
 * the plan is saved.
 */
export function SetupBody({
  workspaceId,
  view,
  setup,
  error,
}: {
  workspaceId: string;
  view: BudgetView;
  setup: Setup;
  error: string | null;
}) {
  const words = useCopy(SETUP_COPY);
  const methods = useCopy(METHOD_COPY);
  const { method, setMethod } = setup;
  const income = view.income.total;
  const defaults = presetBuckets(method, useLanguage());
  const parts =
    defaults.length > 0
      ? allocate(
          income,
          defaults.map((bucket) => bucket.shareBps),
        )
      : [];

  return (
    <>
      <IncomeCard workspaceId={workspaceId} view={view} month={null} />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {METHOD_ORDER.map((item) => {
          const copy = methods[item];
          const selected = item === method;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setMethod(item)}
              aria-pressed={selected}
              className={cn(
                'flex min-w-0 cursor-pointer flex-col gap-3 rounded-card p-4.5 text-left shadow-card outline-hidden focus-visible:shadow-halo-button',
                selected
                  ? 'border-2 border-primary bg-primary-soft'
                  : 'border border-border bg-surface hover:bg-surface-2',
              )}
            >
              {/* The badge drops under the name where four cards leave no room. */}
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-4.5 flex-none rounded-full bg-surface',
                    selected
                      ? 'border-[5px] border-primary'
                      : 'border-[1.5px] border-border-strong',
                  )}
                />
                <span className="text-card-title whitespace-nowrap text-text">
                  {copy.name}
                </span>
                {item === 'jars' ? (
                  <span className="ml-auto inline-flex h-5.5 items-center rounded-badge bg-primary-soft px-2 text-caption font-semibold whitespace-nowrap text-primary">
                    {words.recommended}
                  </span>
                ) : null}
              </span>
              <span className="text-small leading-5 text-text-2">
                {copy.description}
              </span>
              <span aria-hidden="true" className="flex h-2 gap-0.75">
                {copy.segments.map((segment, index) => (
                  <span
                    key={index}
                    className={cn(
                      'rounded-[3px]',
                      SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    )}
                    style={{ flex: `${segment} 1 0` }}
                  />
                ))}
              </span>
              <span className="mt-auto text-caption font-medium text-text-muted">
                {words.suits(copy.forWhom)}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="flex flex-col gap-4 max-md:p-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-card-title text-text">
            {income > 0n
              ? words.previewWith(methods[method].name, formatVnd(income))
              : words.preview(methods[method].name)}
          </h2>
          <p className="text-small text-text-muted">{words.editLater}</p>
        </div>

        {parts.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {defaults.map((bucket, index) => (
              <li
                key={bucket.name}
                className="flex min-w-0 flex-col gap-1.5 rounded-icon border border-border p-3"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-8 rounded-full',
                    SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                  )}
                />
                <span className="truncate text-body font-semibold text-text">
                  {bucket.name}
                </span>
                <AmountText amount={parts[index]!} size={15} />
                <span className="text-caption font-medium text-text-muted">
                  {words.monthly(shareLabel(bucket.shareBps))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-0.5 rounded-icon bg-surface-2 px-4 py-3">
            <span className="text-body font-semibold text-text">
              {method === 'envelopes' ? words.envelopes : words.zeroBased}
            </span>
            <span className="text-small text-text-muted">
              {income > 0n
                ? words.unassigned(formatVnd(income))
                : words.needIncome}
            </span>
          </div>
        )}
      </Card>

      {error ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          {error}
        </p>
      ) : null}
    </>
  );
}
