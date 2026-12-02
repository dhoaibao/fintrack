/** The screen that manages recurring rules, as ADR-035 draws it. */
import type { Category, RecurringRule, Wallet } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  cn,
  EmptyState,
  Skeleton,
  useToast,
} from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { ChevronLeft, Plus, Repeat, RotateCcw, Tag } from 'lucide-react';
import { createElement, useMemo, useState } from 'react';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { PAUSE_REASON_TEXT, RECURRING_COPY } from './copy.js';
import { useRecurringRulesQuery } from './queries.js';
import { RuleFormSheet } from './rule-form-sheet.js';
import { describeSchedule, fullDate } from './schedule.js';

function Loading() {
  return (
    <div
      role="status"
      aria-label={RECURRING_COPY.loading}
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-16 w-full rounded-md" />
      <Skeleton className="h-16 w-full rounded-md" />
      <Skeleton className="h-16 w-full rounded-md" />
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <p role="alert" className="text-legacy-body font-semibold text-ink-900">
        {RECURRING_COPY.loadError}
      </p>
      <Button variant="secondary" size="md" onClick={onRetry} className="h-11">
        <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {RECURRING_COPY.retry}
      </Button>
    </Card>
  );
}

function ruleName(
  rule: RecurringRule,
  categoryById: ReadonlyMap<string, Category>,
): string {
  return (
    rule.title ??
    categoryById.get(rule.categoryId)?.name ??
    RECURRING_COPY.entryLabel
  );
}

function RuleStatus({ rule }: { rule: RecurringRule }) {
  if (rule.status === 'active') {
    return rule.nextRunOn ? (
      <span className="text-small font-semibold text-ink-700">
        {RECURRING_COPY.nextRun(fullDate(rule.nextRunOn))}
      </span>
    ) : null;
  }
  const invalid =
    rule.pauseReason !== null && PAUSE_REASON_TEXT[rule.pauseReason] !== null;
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center whitespace-nowrap rounded-full px-[7px] text-[11px] font-semibold',
        rule.status === 'paused' && invalid
          ? 'bg-warning-bg text-warning-fg'
          : 'bg-ink-100 text-ink-600',
      )}
    >
      {rule.status === 'paused' ? RECURRING_COPY.paused : RECURRING_COPY.ended}
    </span>
  );
}

function RuleRow({
  rule,
  categoryById,
  walletById,
  phone,
  onOpen,
}: {
  rule: RecurringRule;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  /** On a phone the status sits under the text, so the name keeps its room. */
  phone: boolean;
  /** Absent for a member, whose rows do not open. */
  onOpen?: () => void;
}) {
  const category = categoryById.get(rule.categoryId);
  const tint = getCategoryTint(category?.colorToken ?? 'blue');
  // Picked per row, so it is an element and not a component made in render.
  const icon = createElement(category ? getCategoryIcon(category.icon) : Tag, {
    'aria-hidden': true,
    className: 'size-5',
    strokeWidth: 2,
  });
  const reason =
    rule.status === 'paused' && rule.pauseReason
      ? PAUSE_REASON_TEXT[rule.pauseReason]
      : null;
  const source = [category?.name, walletById.get(rule.walletId)?.name]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <>
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full',
          tint.bg,
          tint.fg,
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-legacy-body font-semibold text-ink-900">
          {ruleName(rule, categoryById)}
        </span>
        <span className="text-small text-ink-600">
          {describeSchedule(rule.rrule, rule.startsOn)}
        </span>
        <span className="truncate text-small text-ink-600">{source}</span>
        {phone ? (
          <span className="self-start pt-0.5">
            <RuleStatus rule={rule} />
          </span>
        ) : null}
        {reason ? (
          <span className="text-small font-medium text-warning-fg">
            {reason}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <AmountText
          amount={rule.amount}
          kind={rule.kind}
          currencyTone={rule.kind === 'income' ? 'income' : 'muted'}
          size={15}
        />
        {phone ? null : <RuleStatus rule={rule} />}
      </span>
    </>
  );
  const layout = 'flex min-h-16 w-full items-center gap-3.5 py-3 text-left';

  return (
    <li className="border-b border-ink-100 last:border-b-0">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            layout,
            'cursor-pointer rounded-md outline-hidden focus-visible:shadow-button-ring lg:hover:bg-ink-50',
          )}
        >
          {content}
        </button>
      ) : (
        <div className={layout}>{content}</div>
      )}
    </li>
  );
}

function HelpCard({ className }: { className?: string }) {
  return (
    <Card className={cn('flex flex-col gap-3 p-5 lg:p-6', className)}>
      <h2 className="text-h3 font-bold tracking-[-0.02em]">
        {RECURRING_COPY.helpTitle}
      </h2>
      <ul className="flex flex-col gap-2 text-body-sm text-ink-600">
        {RECURRING_COPY.help.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}

export function RecurringRulesPage() {
  const workspace = useActiveWorkspace();
  const { userId, workspaceId } = workspace;
  const isMobile = useIsMobileViewport();
  const navigate = useNavigate();

  if (userId && workspaceId) {
    return (
      <RecurringRules
        key={workspaceId}
        userId={userId}
        workspaceId={workspaceId}
        timezone={workspace.timezone}
        isOwner={workspace.workspace?.role === 'owner'}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4 pt-4">
      {isMobile ? (
        <MobileHeader onBack={() => void navigate({ to: '/transactions' })} />
      ) : null}
      {workspace.isError ? (
        <LoadError onRetry={() => void workspace.refetch()} />
      ) : (
        <Loading />
      )}
    </div>
  );
}

function MobileHeader({
  onBack,
  onAdd,
  addDisabled = false,
}: {
  onBack: () => void;
  /** Absent for a member, who cannot add. */
  onAdd?: () => void;
  addDisabled?: boolean;
}) {
  return (
    // The sub page header of S-AI-Mobile.dc.html:18-24.
    <header className="flex items-center gap-2.5 pt-2 pb-1">
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={RECURRING_COPY.back}
        onClick={onBack}
        className="size-11 bg-card"
      >
        <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <h1 className="flex-1 text-[17px] font-bold">{RECURRING_COPY.title}</h1>
      {onAdd ? (
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={RECURRING_COPY.add}
          disabled={addDisabled}
          onClick={onAdd}
          className="size-11 bg-card"
        >
          <Plus aria-hidden="true" strokeWidth={2} />
        </Button>
      ) : null}
    </header>
  );
}

function RecurringRules({
  userId,
  workspaceId,
  timezone,
  isOwner,
}: {
  userId: string;
  workspaceId: string;
  timezone: string;
  isOwner: boolean;
}) {
  const isMobile = useIsMobileViewport();
  const navigate = useNavigate();
  const { toast } = useToast();
  const rulesQuery = useRecurringRulesQuery(userId, workspaceId);
  const walletsQuery = useWalletsQuery(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState<{
    id: number;
    rule: RecurringRule | null;
  }>({ id: 0, rule: null });

  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const walletById = useMemo(
    () => new Map(wallets.map((wallet) => [wallet.id, wallet])),
    [wallets],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const rules = rulesQuery.data;
  const queries = [rulesQuery, walletsQuery, categoriesQuery];
  // A row needs the names, and the form needs both lists.
  const ready = rules && walletsQuery.data && categoriesQuery.data;
  const failed = !ready && queries.some((query) => query.isError);

  function openForm(rule: RecurringRule | null) {
    setOpening((previous) => ({ id: previous.id + 1, rule }));
    setOpen(true);
  }

  function retry() {
    for (const query of queries) void query.refetch();
  }

  const list = failed ? (
    <LoadError onRetry={retry} />
  ) : !ready ? (
    <Card className="p-4 lg:p-6">
      <Loading />
    </Card>
  ) : rules.length === 0 ? (
    <EmptyState
      icon={Repeat}
      title={RECURRING_COPY.emptyTitle}
      description={
        isOwner ? RECURRING_COPY.emptyText : RECURRING_COPY.emptyMember
      }
      action={
        isOwner
          ? { label: RECURRING_COPY.add, onClick: () => openForm(null) }
          : undefined
      }
    />
  ) : (
    <Card className="px-4 py-1 lg:px-6 lg:py-3">
      <ul aria-label={RECURRING_COPY.listLabel} className="flex flex-col">
        {rules.map((rule) => (
          <RuleRow
            key={rule.id}
            rule={rule}
            categoryById={categoryById}
            walletById={walletById}
            phone={isMobile}
            onOpen={isOwner ? () => openForm(rule) : undefined}
          />
        ))}
      </ul>
    </Card>
  );

  const memberNote = isOwner ? null : (
    <p className="rounded-md bg-ink-100 px-3.5 py-2.5 text-small font-medium text-ink-700">
      {RECURRING_COPY.memberNote}
    </p>
  );

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      {isMobile ? (
        <MobileHeader
          onBack={() => void navigate({ to: '/transactions' })}
          onAdd={isOwner ? () => openForm(null) : undefined}
          addDisabled={!ready}
        />
      ) : (
        <header className="flex items-end justify-between gap-6 px-1">
          <div className="flex flex-col gap-1">
            <h1 className="text-legacy-h1 font-bold tracking-[-0.03em]">
              {RECURRING_COPY.title}
            </h1>
            <p className="text-legacy-body text-ink-600">
              {RECURRING_COPY.subtitle}
            </p>
          </div>
          {isOwner ? (
            <Button
              disabled={!ready}
              onClick={() => openForm(null)}
              className="h-11 shrink-0 px-5 font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              {RECURRING_COPY.add}
            </Button>
          ) : null}
        </header>
      )}

      {memberNote}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="min-w-0 lg:col-span-8">{list}</div>
        <HelpCard className="self-start lg:col-span-4" />
      </div>

      {isOwner ? (
        <RuleFormSheet
          open={open}
          openingId={opening.id}
          onOpenChange={setOpen}
          userId={userId}
          workspaceId={workspaceId}
          timezone={timezone}
          wallets={wallets}
          categories={categories}
          rule={opening.rule}
          ruleName={opening.rule ? ruleName(opening.rule, categoryById) : ''}
          onSaved={(title) => toast({ tone: 'compact', title })}
        />
      ) : null}
    </section>
  );
}
