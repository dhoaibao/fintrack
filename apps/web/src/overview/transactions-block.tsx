/**
 * The rows of S01: the latest ones on a wide screen, today's ones on a phone
 * (S-Overview-Desktop:80-98, S-Overview-Mobile:61-71).
 */
import type {
  Category,
  Transaction,
  TransactionList,
  Wallet,
} from '@fintrack/shared';
import { AmountText, Button, Card, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { addDaysToIsoDate, formatTimeInZone } from '../lib/date.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import {
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
} from '../transactions/category-visuals.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';
import {
  BLOCK_TITLE,
  BlockError,
  BlockSkeleton,
  MORE_LINK,
  MoreLinkText,
  type BlockData,
} from './block-parts.js';
import { OVERVIEW_COPY, shortDay } from './copy.js';

/** The rows that the desktop card holds, as the artboard draws it. */
export const RECENT_ROWS = 6;

/** The names that a row needs beside the transaction itself. */
export interface RowNames {
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
}

function SourceMark({ source }: { source: Transaction['source'] }) {
  // The same marks as on S03.
  const mark =
    source === 'quick_add'
      ? { label: 'AI', colors: 'bg-brand-100 text-brand-700' }
      : source === 'recurring'
        ? { label: 'Định kỳ', colors: 'bg-ink-100 text-ink-600' }
        : null;
  return mark ? (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-full px-[7px] text-[11px] font-semibold whitespace-nowrap',
        mark.colors,
      )}
    >
      {mark.label}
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
  /** The phone artboard puts the mark under the title. */
  phone: boolean;
}) {
  const { categoryById, walletById, timezone } = names;
  const { Icon, tint } = getTransactionVisual(tx, categoryById);

  return (
    <li>
      <Link
        to="/transactions"
        search={{ tx: tx.id }}
        className="flex min-h-16 items-center gap-3.5 rounded-md py-1.5 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring"
      >
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            tint.bg,
            tint.fg,
          )}
        >
          <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-legacy-body font-semibold text-ink-900">
              {getTransactionDisplayTitle(tx, categoryById)}
            </span>
            {phone ? null : <SourceMark source={tx.source} />}
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            {phone ? <SourceMark source={tx.source} /> : null}
            <span className="truncate text-small text-ink-600">
              {getTransactionCategoryLabel(tx, categoryById)} ·{' '}
              {getTransactionWalletLabel(tx, walletById)} ·{' '}
              {formatTimeInZone(tx.occurredAt, timezone)}
            </span>
          </span>
        </span>
        <AmountText
          amount={tx.amount}
          kind={tx.kind}
          currencyTone={tx.kind === 'income' ? 'income' : 'muted-on-tint'}
          className={cn('shrink-0', tx.kind === 'transfer' && 'text-ink-600')}
          size={15}
        />
      </Link>
    </li>
  );
}

/** One day's label and what it added up to; transfers change nothing. */
function DayGroup({
  label,
  net,
  children,
}: {
  label: string;
  net: bigint;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 pt-4 pb-1.5">
        <h3 className="text-legacy-body font-bold text-ink-900">{label}</h3>
        <AmountText
          amount={net < 0n ? -net : net}
          kind={net > 0n ? 'income' : net < 0n ? 'expense' : 'balance'}
          currencyTone="muted"
          size={15}
          className="text-small font-semibold text-ink-500"
        />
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

/** Income less spending; a transfer changes neither. */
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
  const rows = names.data;
  if (!rows) {
    return names.failed ? (
      <BlockError
        message={OVERVIEW_COPY.transactionsError}
        onRetry={names.retry}
        className="h-full"
      />
    ) : (
      <BlockSkeleton
        label={OVERVIEW_COPY.transactionsLoading}
        className="min-h-[420px]"
      />
    );
  }

  const shown = todays.slice(0, RECENT_ROWS);
  const earlier = list.data
    ? earlierDays(
        list.data.days,
        today,
        RECENT_ROWS - shown.length,
        new Set(todays.map((tx) => tx.id)),
      )
    : [];
  // A month with transfers only counts no money, yet it has rows to show.
  const nothingBefore =
    list.data !== undefined && !list.data.days.some((day) => day.date < today);
  if (monthEmpty && nothingBefore) return <EmptyTransactions />;

  return (
    <section aria-label={OVERVIEW_COPY.recentTitle} className="flex h-full">
      <Card padding="none" className="flex min-w-0 flex-1 flex-col gap-1 p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className={BLOCK_TITLE}>{OVERVIEW_COPY.recentTitle}</h2>
          <Link to="/transactions" search={{}} className={MORE_LINK}>
            <MoreLinkText>{OVERVIEW_COPY.recentAll}</MoreLinkText>
          </Link>
        </div>
        <ul className="flex flex-col">
          {shown.length > 0 ? (
            <DayGroup label={OVERVIEW_COPY.today} net={netOf(todays)}>
              {shown.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  names={rows}
                  phone={false}
                />
              ))}
            </DayGroup>
          ) : (
            <li className="py-4 text-center text-body-sm text-ink-500">
              {OVERVIEW_COPY.todayEmpty}
            </li>
          )}
          {earlier.map((day) => (
            <DayGroup
              key={day.date}
              label={dayName(day.date, today)}
              net={day.income - day.expense}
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
        {list.data ? null : list.failed ? (
          <BlockError
            message={OVERVIEW_COPY.earlierError}
            onRetry={list.retry}
            className="p-3"
          />
        ) : (
          <BlockSkeleton
            label={OVERVIEW_COPY.transactionsLoading}
            className="h-16 flex-none rounded-md"
          />
        )}
      </Card>
    </section>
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
    <section
      aria-label={OVERVIEW_COPY.todayTitle}
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className={BLOCK_TITLE}>{OVERVIEW_COPY.todayTitle}</h2>
        <Link to="/transactions" search={{}} className={MORE_LINK}>
          <MoreLinkText>{OVERVIEW_COPY.todayAll}</MoreLinkText>
        </Link>
      </div>
      {transactions.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-4 py-8 text-center">
          <p className="text-body-sm text-ink-500">
            {OVERVIEW_COPY.todayEmpty}
          </p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => openAddTransaction('expense')}
            className="h-11"
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
            {OVERVIEW_COPY.addTransaction}
          </Button>
        </Card>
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
        <Card padding="none" className="px-4 pb-2">
          <ul className="flex flex-col">
            <DayGroup label={OVERVIEW_COPY.today} net={netOf(transactions)}>
              {transactions.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} names={rows} phone />
              ))}
            </DayGroup>
          </ul>
        </Card>
      )}
    </section>
  );
}
