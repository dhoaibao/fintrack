/** The screen that manages recurring rules, as S03b draws it (ADR-050). */
import type { Category, RecurringRule, Wallet } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Chip,
  cn,
  EmptyState,
  Skeleton,
  useToast,
} from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  Repeat,
  Tag,
} from 'lucide-react';
import { createElement, useMemo, useState, type ReactNode } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import { SearchField } from '../shell/search-field.js';
import {
  getCategoryIcon,
  getCategoryTint,
} from '../transactions/category-visuals.js';
import { PAUSE_REASON_TEXT, RECURRING_COPY } from './copy.js';
import { useRecurringRulesQuery } from './queries.js';
import { RuleFormSheet } from './rule-form-sheet.js';
import { describeSchedule, fullDate } from './schedule.js';

type RuleFilter = 'all' | 'active' | 'paused';

const FILTERS: readonly { filter: RuleFilter; label: string }[] = [
  { filter: 'all', label: RECURRING_COPY.filterAll },
  { filter: 'active', label: RECURRING_COPY.filterActive },
  { filter: 'paused', label: RECURRING_COPY.filterPaused },
];

/** "Thêm lịch định kỳ" of the header; `onAdd` absent while it cannot act. */
interface AddAction {
  onAdd?: () => void;
}

/**
 * From 768px the way here, the title, search, and add; on a phone the header of
 * a sub-page. Neither waits for the rules.
 */
function PageHeader({
  phone,
  add,
}: {
  phone: boolean;
  /** Null for a member, who cannot add. */
  add: AddAction | null;
}) {
  const navigate = useNavigate();

  if (phone) {
    return (
      <header className="flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={RECURRING_COPY.back}
          onClick={() => void navigate({ to: '/transactions' })}
          className="[&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {RECURRING_COPY.title}
        </h1>
        {add ? (
          <Button
            size="icon-lg"
            aria-label={RECURRING_COPY.add}
            disabled={!add.onAdd}
            onClick={add.onAdd}
            className="[&_svg]:size-[17px]"
          >
            <Plus aria-hidden="true" strokeWidth={2.2} />
          </Button>
        ) : null}
      </header>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <nav
          aria-label={RECURRING_COPY.crumbs}
          className="flex items-center gap-1.5 text-small leading-[19px] text-text-muted"
        >
          <Link
            to="/transactions"
            search={{}}
            className="rounded-badge outline-hidden hover:underline focus-visible:shadow-halo-button"
          >
            {RECURRING_COPY.crumbParent}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5" />
          <span aria-current="page" className="font-semibold text-text-2">
            {RECURRING_COPY.title}
          </span>
        </nav>
        <h1 className="text-h1 text-text">{RECURRING_COPY.title}</h1>
        <p className="text-body text-text-muted">{RECURRING_COPY.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField />
        {add ? (
          <Button disabled={!add.onAdd} onClick={add.onAdd}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {RECURRING_COPY.add}
          </Button>
        ) : null}
      </div>
    </header>
  );
}

/** The placeholders of the count, the chips, and the rows, in their order. */
function Loading({ phone }: { phone: boolean }) {
  const rows = [0, 1, 2].map((row) => (
    <Skeleton key={row} className="h-14 w-full rounded-icon" />
  ));
  const chips = (
    <div className="flex gap-1.5">
      <Skeleton className="h-7.5 w-16 rounded-full" />
      <Skeleton className="h-7.5 w-24 rounded-full" />
      <Skeleton className="h-7.5 w-24 rounded-full" />
    </div>
  );
  const note = (
    <span className="text-caption font-medium text-text-muted">
      {RECURRING_COPY.loadingText}
    </span>
  );
  return (
    <div
      role="status"
      aria-label={RECURRING_COPY.loading}
      className="flex flex-col gap-3"
    >
      {phone ? (
        <>
          <Skeleton className="h-4.5 w-32" />
          {chips}
          <Card padding="none" className="flex flex-col gap-3 p-4">
            {rows}
            {note}
          </Card>
        </>
      ) : (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-5.5 w-32" />
            {chips}
          </div>
          {rows}
          {note}
        </Card>
      )}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <p role="alert" className="text-body font-semibold text-text">
        {RECURRING_COPY.loadError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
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

const BADGE =
  'inline-flex h-5 items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap';

/** When it runs next, or the word for a rule that does not run. */
function RuleStatus({ rule }: { rule: RecurringRule }) {
  if (rule.status === 'active') {
    return rule.nextRunOn ? (
      <span className="text-caption leading-[17px] font-semibold whitespace-nowrap text-text-muted tabular-nums">
        {RECURRING_COPY.nextRun(fullDate(rule.nextRunOn))}
      </span>
    ) : null;
  }
  const invalid =
    rule.pauseReason !== null && PAUSE_REASON_TEXT[rule.pauseReason] !== null;
  return (
    <span
      className={cn(
        BADGE,
        rule.status === 'paused' && invalid
          ? 'bg-warning-soft text-warning'
          : 'bg-surface-2 text-text-2',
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
  onOpen,
}: {
  rule: RecurringRule;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  /** Absent for a member, whose rows do not open. */
  onOpen?: () => void;
}) {
  const category = categoryById.get(rule.categoryId);
  const tint = getCategoryTint(category?.colorToken ?? 'blue');
  // Picked per row, so it is an element and not a component made in render.
  const icon = createElement(category ? getCategoryIcon(category.icon) : Tag, {
    'aria-hidden': true,
    className: 'size-[17px]',
    strokeWidth: 2,
  });
  const reason =
    rule.status === 'paused' && rule.pauseReason
      ? PAUSE_REASON_TEXT[rule.pauseReason]
      : null;
  const line = [
    describeSchedule(rule.rrule, rule.startsOn),
    // A rule without a title is already named by its category (ADR-058).
    rule.title ? category?.name : undefined,
    walletById.get(rule.walletId)?.name,
  ]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <>
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-icon',
          tint.bg,
          tint.fg,
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body font-semibold text-text">
          {ruleName(rule, categoryById)}
        </span>
        <span className="text-caption font-medium text-text-muted">{line}</span>
        {reason ? (
          <span className="text-caption font-medium text-warning">
            {reason}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <AmountText
          amount={rule.amount}
          kind={rule.kind}
          className="text-body leading-5 font-bold"
        />
        <RuleStatus rule={rule} />
      </span>
    </>
  );
  const layout = 'flex w-full items-start gap-3 py-3.5 text-left';

  return (
    <li className="border-t border-border first:border-t-0">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            layout,
            'cursor-pointer rounded-icon outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button',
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

/** "Cách hoạt động": a card from 768px, a callout on a phone. */
function Help({ phone }: { phone: boolean }) {
  if (phone) {
    return (
      <section
        aria-label={RECURRING_COPY.helpTitle}
        className="flex items-start gap-3 rounded-notice border border-primary/30 bg-primary-soft px-4 py-3.5"
      >
        <span className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-primary">
          <Info aria-hidden="true" className="size-4" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-body font-semibold text-text">
            {RECURRING_COPY.helpTitle}
          </h2>
          <p className="text-small leading-[19px] text-text-2">
            {RECURRING_COPY.helpShort}
          </p>
        </div>
      </section>
    );
  }
  return (
    <Card className="flex min-w-0 flex-col gap-2.5">
      <h2 className="text-card-title text-text">{RECURRING_COPY.helpTitle}</h2>
      <ul className="flex list-disc flex-col gap-2 pl-4.5 text-small leading-5 text-text-2">
        {RECURRING_COPY.help.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}

/** The list beside the help from 1024px, and above it below that. */
function Columns({ phone, children }: { phone: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-3 md:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
      <Help phone={phone} />
    </div>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 md:gap-6">
      {children}
    </section>
  );
}

export function RecurringRulesPage() {
  const workspace = useActiveWorkspace();
  const { userId, workspaceId } = workspace;
  const phone = useMediaQuery(PHONE_QUERY);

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
    <Page>
      {/* The role is not known yet, so add stands in its place and is off. */}
      <PageHeader phone={phone} add={{}} />
      <Columns phone={phone}>
        {workspace.isError ? (
          <LoadError onRetry={() => void workspace.refetch()} />
        ) : (
          <Loading phone={phone} />
        )}
      </Columns>
    </Page>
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
  const phone = useMediaQuery(PHONE_QUERY);
  const { toast } = useToast();
  const rulesQuery = useRecurringRulesQuery(userId, workspaceId);
  const walletsQuery = useWalletsQuery(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<RuleFilter>('all');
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

  const shown = (rules ?? []).filter(
    (rule) => filter === 'all' || rule.status === filter,
  );
  const pausedCount = (rules ?? []).filter(
    (rule) => rule.status === 'paused',
  ).length;

  function listed(all: readonly RecurringRule[]) {
    const count = RECURRING_COPY.count(all.length);
    const chips = (
      <div
        role="group"
        aria-label={RECURRING_COPY.filters}
        className="flex flex-wrap items-center gap-1.5"
      >
        {FILTERS.map((each) => (
          <Chip
            key={each.filter}
            selected={filter === each.filter}
            count={each.filter === 'paused' ? pausedCount : undefined}
            onClick={() => setFilter(each.filter)}
          >
            {each.label}
          </Chip>
        ))}
      </div>
    );
    const rows =
      shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-card-title text-text">
            {RECURRING_COPY.filterEmpty}
          </p>
          <Button
            variant="secondary"
            onClick={() => setFilter('all')}
            className="max-md:h-11"
          >
            {RECURRING_COPY.filterReset}
          </Button>
        </div>
      ) : (
        <ul aria-label={RECURRING_COPY.listLabel} className="flex flex-col">
          {shown.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              categoryById={categoryById}
              walletById={walletById}
              onOpen={isOwner ? () => openForm(rule) : undefined}
            />
          ))}
        </ul>
      );
    return phone ? (
      <>
        <p className="text-small leading-[19px] text-text-muted">{count}</p>
        {chips}
        <Card padding="none" className="px-4 py-0.5">
          {rows}
        </Card>
      </>
    ) : (
      <Card className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-card-title text-text">{count}</h2>
          {chips}
        </div>
        {rows}
      </Card>
    );
  }

  return (
    <Page>
      <PageHeader
        phone={phone}
        add={
          isOwner ? { onAdd: ready ? () => openForm(null) : undefined } : null
        }
      />

      {isOwner ? null : (
        <p className="rounded-control bg-surface-2 px-3.5 py-2.5 text-small font-medium text-text-2">
          {RECURRING_COPY.memberNote}
        </p>
      )}

      <Columns phone={phone}>
        {failed ? (
          <LoadError onRetry={retry} />
        ) : !ready ? (
          <Loading phone={phone} />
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
          listed(rules)
        )}
      </Columns>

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
    </Page>
  );
}
