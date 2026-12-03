/**
 * The rows of S01: the latest ones on a wide screen, narrowed by kind, and
 * today's ones on a phone (ADR-048).
 */
import type {
  Category,
  Transaction,
  TransactionKind,
  TransactionList,
  Wallet,
} from '@fintrack/shared';
import { AmountText, Button, Chip, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { addDaysToIsoDate, formatTimeInZone } from '../lib/date.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import {
  amountKindOf,
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
  isPlainAmount,
} from '../transactions/category-visuals.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';
import {
  BlockCard,
  BlockError,
  BlockSkeleton,
  MORE_LINK,
  MoreLinkText,
  type BlockData,
} from './block-parts.js';
import { OVERVIEW_COPY, shortDay } from './copy.js';
import { walletLook } from './visuals.js';

/** The rows that the desktop card holds, as the board draws it. */
export const RECENT_ROWS = 6;

/** The names that a row needs beside the transaction itself. */
export interface RowNames {
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
}

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_168px_56px_128px] gap-3';

const FILTERS: readonly { kind: TransactionKind | null; label: string }[] = [
  { kind: null, label: OVERVIEW_COPY.filterAll },
  { kind: 'expense', label: OVERVIEW_COPY.filterExpense },
  { kind: 'income', label: OVERVIEW_COPY.filterIncome },
  { kind: 'transfer', label: OVERVIEW_COPY.filterTransfer },
];

function SourceMark({ source }: { source: Transaction['source'] }) {
  // The same marks as on S03.
  const label =
    source === 'quick_add' ? 'AI' : source === 'recurring' ? 'Định kỳ' : null;
  return label ? (
    <span className="inline-flex h-4.5 shrink-0 items-center rounded-badge bg-primary-soft px-2 text-caption font-semibold whitespace-nowrap text-primary">
      {label}
    </span>
  ) : null;
}

function TransactionRow({
  tx,
  names,
  phone,
}: {
  tx: Transaction;
  names: RowNames;
  phone: boolean;
}) {
  const { categoryById, walletById, timezone } = names;
  const { Icon, tint } = getTransactionVisual(tx, categoryById);
  const category = getTransactionCategoryLabel(tx, categoryById);
  const wallet = getTransactionWalletLabel(tx, walletById);
  const from = walletById.get(tx.walletId);
  const time = formatTimeInZone(tx.occurredAt, timezone);
  const amount = (
    <AmountText
      amount={tx.amount}
      kind={amountKindOf(tx.kind)}
      className={cn(
        'text-right text-body leading-5 font-bold',
        isPlainAmount(tx.kind) && 'text-text',
      )}
    />
  );

  return (
    <li className="border-t border-border first:border-t-0">
      <Link
        to="/transactions"
        search={{ tx: tx.id }}
        className={cn(
          'min-h-14.5 items-center rounded-control outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button',
          phone ? 'flex gap-3' : cn(COLUMNS, 'px-3'),
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-icon',
              tint.bg,
              tint.fg,
            )}
          >
            <Icon aria-hidden="true" className="size-[17px]" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-col gap-px">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-body font-semibold text-text">
                {getTransactionDisplayTitle(tx, categoryById)}
              </span>
              <SourceMark source={tx.source} />
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {phone ? `${category} · ${wallet} · ${time}` : category}
            </span>
          </span>
        </span>
        {phone ? null : (
          <>
            <span className="flex min-w-0 items-center gap-2 text-small text-text-2">
              {from ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 flex-none rounded-[3px]',
                    walletLook(from).fill,
                  )}
                />
              ) : null}
              <span className="truncate">{wallet}</span>
            </span>
            <span className="text-small text-text-muted tabular-nums">
              {time}
            </span>
          </>
        )}
        {amount}
      </Link>
    </li>
  );
}

/** One day's label, its count, and what it added up to; transfers add nothing. */
function DayGroup({
  label,
  detail,
  net,
  children,
}: {
  label: string;
  detail: string;
  /** Left out while the rows are narrowed to one kind. */
  net?: bigint;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col">
      <div className="mt-1.5 flex h-9 items-center justify-between gap-2 rounded-icon-sm bg-surface-2 px-3">
        <h3 className="text-caption font-semibold text-text-2">
          {label}{' '}
          <span className="font-medium text-text-muted">· {detail}</span>
        </h3>
        {net === undefined ? null : (
          <AmountText
            amount={net < 0n ? -net : net}
            kind={net > 0n ? 'income' : net < 0n ? 'expense' : 'balance'}
            className="text-caption leading-4 font-semibold text-text-muted"
          />
        )}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </li>
  );
}

function dayName(date: string, today: string): string {
  if (date === today) return OVERVIEW_COPY.today;
  return date === addDaysToIsoDate(today, -1)
    ? OVERVIEW_COPY.yesterday
    : shortDay(date);
}

/**
 * The rows of the days before today that still fit in the card. A row that
 * today's rows hold is left out: `today` of this screen and the read of today's
 * rows may be a night apart, and a read of the list may be older than a write.
 */
export function earlierDays(
  days: TransactionList['days'],
  today: string,
  most: number,
  shown: ReadonlySet<string> = new Set(),
): TransactionList['days'] {
  const kept: TransactionList['days'] = [];
  let room = most;
  for (const day of days) {
    if (room <= 0) break;
    if (day.date >= today) continue;
    const transactions = day.transactions
      .filter((tx) => !shown.has(tx.id))
      .slice(0, room);
    if (transactions.length === 0) continue;
    room -= transactions.length;
    kept.push({ ...day, transactions });
  }
  return kept;
}

/** Income less spending; a transfer or an adjustment changes neither. */
function netOf(transactions: readonly Transaction[]): bigint {
  return transactions.reduce(
    (sum, tx) =>
      tx.kind === 'income'
        ? sum + tx.amount
        : tx.kind === 'expense'
          ? sum - tx.amount
          : sum,
    0n,
  );
}

interface LoadedDay {
  date: string;
  net: bigint;
  transactions: readonly Transaction[];
}

/** The first rows of one kind, or of every kind, over the loaded days. */
function narrowed(
  days: readonly LoadedDay[],
  kind: TransactionKind | null,
): (LoadedDay & { count: number })[] {
  let room = RECENT_ROWS;
  const kept: (LoadedDay & { count: number })[] = [];
  for (const day of days) {
    const matching = day.transactions.filter(
      (tx) => kind === null || tx.kind === kind,
    );
    const transactions = matching.slice(0, room);
    if (transactions.length === 0) continue;
    room -= transactions.length;
    kept.push({ ...day, transactions, count: matching.length });
  }
  return kept;
}

const allLink = (
  <Link to="/transactions" search={{}} className={MORE_LINK}>
    <MoreLinkText>{OVERVIEW_COPY.recentAll}</MoreLinkText>
  </Link>
);

/**
 * Today's rows are those of `/overview`; the days before come from a read of
 * their own, so each part loads and fails by itself.
 */
export function RecentBlock({
  todays,
  list,
  names,
  today,
  monthEmpty,
}: {
  todays: readonly Transaction[];
  list: BlockData<TransactionList>;
  names: BlockData<RowNames>;
  today: string;
  /** `/overview` counts no money and no row today. */
  monthEmpty: boolean;
}) {
  const [kind, setKind] = useState<TransactionKind | null>(null);
  const rows = names.data;
  if (!rows) {
    return (
      <BlockCard title={OVERVIEW_COPY.recentTitle} aside={allLink}>
        {names.failed ? (
          <BlockError
            message={OVERVIEW_COPY.transactionsError}
            onRetry={names.retry}
          />
        ) : (
          <BlockSkeleton label={OVERVIEW_COPY.transactionsLoading} />
        )}
      </BlockCard>
    );
  }

  // A month with transfers only counts no money, yet it has rows to show.
  const nothingBefore =
    list.data !== undefined && !list.data.days.some((day) => day.date < today);
  if (monthEmpty && nothingBefore) return <EmptyTransactions />;

  const earlier = list.data
    ? earlierDays(
        list.data.days,
        today,
        Number.MAX_SAFE_INTEGER,
        new Set(todays.map((tx) => tx.id)),
      )
    : [];
  const days = narrowed(
    [
      { date: today, net: netOf(todays), transactions: todays },
      ...earlier.map((day) => ({
        date: day.date,
        net: day.income - day.expense,
        transactions: day.transactions,
      })),
    ],
    kind,
  );
  const count = days.reduce((sum, day) => sum + day.transactions.length, 0);

  return (
    <BlockCard
      title={OVERVIEW_COPY.recentTitle}
      subtitle={
        count > 0
          ? `${count} giao dịch trong ${days.length} ngày gần nhất`
          : undefined
      }
      aside={allLink}
    >
      <div
        role="group"
        aria-label={OVERVIEW_COPY.filters}
        className="mt-3.5 flex flex-wrap gap-1.5"
      >
        {FILTERS.map((filter) => (
          <Chip
            key={filter.label}
            selected={kind === filter.kind}
            onClick={() => setKind(filter.kind)}
          >
            {filter.label}
          </Chip>
        ))}
      </div>
      <div
        aria-hidden="true"
        className={cn(
          COLUMNS,
          'px-3 pt-3 pb-1 text-overline tracking-[0.04em] text-text-muted uppercase',
        )}
      >
        <span>{OVERVIEW_COPY.columnTitle}</span>
        <span>{OVERVIEW_COPY.columnWallet}</span>
        <span>{OVERVIEW_COPY.columnTime}</span>
        <span className="text-right">{OVERVIEW_COPY.columnAmount}</span>
      </div>
      {count === 0 ? (
        <p className="py-4 text-center text-small text-text-muted">
          {kind === null ? OVERVIEW_COPY.todayEmpty : OVERVIEW_COPY.filterEmpty}
        </p>
      ) : (
        <ul className="flex flex-col">
          {kind === null && todays.length === 0 ? (
            <li className="py-3 text-center text-small text-text-muted">
              {OVERVIEW_COPY.todayEmpty}
            </li>
          ) : null}
          {days.map((day) => (
            <DayGroup
              key={day.date}
              label={dayName(day.date, today)}
              detail={`${shortDay(day.date)} · ${day.count} giao dịch`}
              net={kind === null ? day.net : undefined}
            >
              {day.transactions.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  names={rows}
                  phone={false}
                />
              ))}
            </DayGroup>
          ))}
        </ul>
      )}
      {list.data ? null : list.failed ? (
        <BlockError message={OVERVIEW_COPY.earlierError} onRetry={list.retry} />
      ) : (
        <BlockSkeleton label={OVERVIEW_COPY.transactionsLoading} />
      )}
    </BlockCard>
  );
}

export function TodayBlock({
  transactions,
  names,
}: {
  /** Of `/overview`, so that today's rows stay those of one read. */
  transactions: readonly Transaction[];
  names: BlockData<RowNames>;
}) {
  const { openAddTransaction } = useTransactionModal();
  const rows = names.data;

  return (
    <BlockCard
      title={OVERVIEW_COPY.todayTitle}
      aside={
        <Link to="/transactions" search={{}} className={MORE_LINK}>
          <MoreLinkText>{OVERVIEW_COPY.todayAll}</MoreLinkText>
        </Link>
      }
    >
      {transactions.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-small text-text-muted">
            {OVERVIEW_COPY.todayEmpty}
          </p>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => openAddTransaction('expense')}
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {OVERVIEW_COPY.addTransaction}
          </Button>
        </div>
      ) : !rows ? (
        names.failed ? (
          <BlockError
            message={OVERVIEW_COPY.transactionsError}
            onRetry={names.retry}
          />
        ) : (
          <BlockSkeleton label={OVERVIEW_COPY.transactionsLoading} />
        )
      ) : (
        <ul className="mt-1.5 flex flex-col">
          <DayGroup
            label={OVERVIEW_COPY.today}
            detail={`${transactions.length} giao dịch`}
            net={netOf(transactions)}
          >
            {transactions.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} names={rows} phone />
            ))}
          </DayGroup>
        </ul>
      )}
    </BlockCard>
  );
}
