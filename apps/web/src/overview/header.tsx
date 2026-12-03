/** The top of S01: the header of the wide screen and the band of a phone. */
import type { Overview } from '@fintrack/shared';
import { formatVnd } from '@fintrack/shared';
import { Button, Skeleton, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Pencil,
  Plus,
  Repeat,
  Search,
  Sparkle,
  type LucideIcon,
} from 'lucide-react';
import { isApplePlatform } from '../lib/platform.js';
import { BellButton } from '../notifications/bell.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { AccountMenu, Avatar, useAccount } from '../shell/account-menu.js';
import { useShell } from '../shell/shell-context.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { OVERVIEW_COPY } from './copy.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

export function OverviewHeader({
  date,
  title,
  month,
  onCustomize,
}: {
  date: string;
  title: string;
  /** The current month; other months have no reads yet (ADR-048). */
  month: string;
  onCustomize: () => void;
}) {
  const shell = useShell();
  const { openAddTransaction, openQuickAdd } = useTransactionModal();

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-small text-text-muted">{date}</span>
        <h1 className="text-h1 break-words text-text">{title}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-9.5 items-center rounded-control border border-border bg-surface px-3 text-small font-semibold whitespace-nowrap text-text">
          {month}
        </span>
        <Button variant="secondary" onClick={onCustomize}>
          <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {OVERVIEW_COPY.customize}
        </Button>
        <button
          type="button"
          onClick={shell.openSearch}
          className={cn(
            'flex h-9.5 w-50 cursor-text items-center gap-2 rounded-control border border-border bg-surface pr-2 pl-3 text-small text-text-muted',
            FOCUS,
          )}
        >
          <Search aria-hidden="true" className="size-4" strokeWidth={2} />
          <span className="flex-1 text-left">{OVERVIEW_COPY.search}</span>
          <kbd
            aria-hidden="true"
            className="inline-flex h-5.5 items-center rounded-kbd bg-surface-2 px-1.5 font-sans text-overline tracking-normal"
          >
            {isApplePlatform() ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>
        <BellButton unread={shell.unread} onClick={shell.openNotifications} />
        <Button variant="secondary" onClick={() => openQuickAdd()}>
          <Sparkle aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {OVERVIEW_COPY.quickAdd}
        </Button>
        <Button onClick={() => openAddTransaction('expense')}>
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {OVERVIEW_COPY.addTransaction}
        </Button>
      </div>
    </header>
  );
}

const QUICK =
  'flex min-w-11 flex-col items-center gap-1.5 rounded-card text-caption font-semibold text-band-action cursor-pointer';

function QuickTile({ Icon }: { Icon: LucideIcon }) {
  return (
    <span className="flex size-13 items-center justify-center rounded-card bg-band-fill text-on-band">
      <Icon aria-hidden="true" className="size-5.5" strokeWidth={2} />
    </span>
  );
}

/** What this month changed, in the pill under the total. */
function BandNet({ net }: { net: bigint }) {
  const Arrow = net >= 0n ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        'inline-flex h-5.5 items-center gap-1 self-start rounded-badge px-2 text-caption font-semibold whitespace-nowrap tabular-nums',
        net >= 0n
          ? 'bg-band-good-soft text-band-good'
          : 'bg-band-fill text-on-band',
      )}
    >
      <Arrow aria-hidden="true" className="size-3" strokeWidth={2.6} />
      {net > 0n ? '+' : net < 0n ? '−' : ''}
      {formatVnd(net < 0n ? -net : net)} ₫ {OVERVIEW_COPY.thisMonth}
    </span>
  );
}

export function PhoneBand({
  greeting,
  name,
  overview,
  loading,
  totalLabel,
}: {
  greeting: string;
  name: string;
  /** Undefined while it loads or after it failed. */
  overview: Overview | undefined;
  /** The total is still to come, and its placeholder holds its place. */
  loading: boolean;
  totalLabel: string;
}) {
  const shell = useShell();
  const { initials } = useAccount();
  const { openAddTransaction, openQuickAdd } = useTransactionModal();

  return (
    <header className="rounded-b-band bg-band pb-16">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <AccountMenu
            trigger={
              <button
                type="button"
                aria-label="Tài khoản"
                className={cn(
                  'flex size-11 flex-none cursor-pointer items-center justify-center rounded-full',
                  FOCUS,
                )}
              >
                <Avatar
                  initials={initials}
                  size="lg"
                  className="bg-band-avatar text-on-band-avatar"
                />
              </button>
            }
          />
          <h1 className="flex min-w-0 flex-col">
            <span className="text-caption font-medium text-band-label">
              {greeting}
            </span>
            <span className="sr-only">, </span>
            <span className="truncate text-h2 text-on-band">{name}</span>
          </h1>
        </div>
        <div className="flex flex-none gap-2">
          <button
            type="button"
            aria-label={OVERVIEW_COPY.search}
            onClick={shell.openSearch}
            className={cn(
              'flex size-11 cursor-pointer items-center justify-center rounded-[12px] bg-band-fill text-on-band',
              FOCUS,
            )}
          >
            <Search
              aria-hidden="true"
              className="size-[19px]"
              strokeWidth={2}
            />
          </button>
          <BellButton
            band
            unread={shell.unread}
            onClick={shell.openNotifications}
          />
        </div>
      </div>

      {overview ? (
        <div className="flex flex-col gap-1.5 px-4 pt-5.5">
          <span className="text-small text-band-label">{totalLabel}</span>
          <span
            data-money=""
            className="text-display whitespace-nowrap text-on-band tabular-nums"
          >
            {overview.totalAssets < 0n ? '−' : ''}
            {formatVnd(
              overview.totalAssets < 0n
                ? -overview.totalAssets
                : overview.totalAssets,
            )}
            <span className="ml-1 text-[length:0.62em] font-semibold tracking-normal text-band-muted">
              ₫
            </span>
          </span>
          <BandNet net={overview.monthIncome - overview.monthExpense} />
        </div>
      ) : loading ? (
        // The label, the total, and the pill of the month under it.
        <div
          data-testid="band-total-loading"
          className="flex flex-col gap-1.5 px-4 pt-5.5"
        >
          <Skeleton className="h-4.75 w-32 rounded-full bg-band-fill" />
          <Skeleton className="h-10 w-56 rounded-control bg-band-fill" />
          <Skeleton className="h-5.5 w-40 rounded-badge bg-band-fill" />
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2 px-4 pt-5">
        <button
          type="button"
          onClick={() => openQuickAdd()}
          className={cn(QUICK, FOCUS)}
        >
          <QuickTile Icon={Sparkle} />
          {OVERVIEW_COPY.quickAdd}
        </button>
        <button
          type="button"
          onClick={() => openAddTransaction('transfer')}
          className={cn(QUICK, FOCUS)}
        >
          <QuickTile Icon={ArrowLeftRight} />
          {OVERVIEW_COPY.addWallet}
        </button>
        <Link to={RECURRING_RULES_PATH} className={cn(QUICK, FOCUS)}>
          <QuickTile Icon={Repeat} />
          {OVERVIEW_COPY.recurring}
        </Link>
      </div>
    </header>
  );
}
