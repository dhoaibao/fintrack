/** The wallet cards and their actions, as Main draws them (ADR-048, ADR-065). */
import {
  formatVnd,
  type OverviewInsights,
  type Wallet,
} from '@fintrack/shared';
import { Button, cn, Skeleton, useCopy, useLanguage } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { lastDigits } from '../wallets/copy.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { BlockCard, BlockError, type BlockData } from './block-parts.js';
import { OVERVIEW_COPY, WALLET_TYPE_LABELS, walletChange } from './copy.js';
import { walletLook } from './visuals.js';

/** What moved in each wallet since day 1, by its id (ADR-069). */
export type Moves = ReadonlyMap<string, bigint>;

export const movesOf = (changes: OverviewInsights['changes']): Moves =>
  new Map(changes.wallets.map((each) => [each.walletId, each.amount]));

function WalletCard({
  wallet,
  swiped,
  moved,
}: {
  wallet: Wallet;
  swiped: boolean;
  /** Left out while it is read. */
  moved?: bigint;
}) {
  const look = walletLook(wallet);
  const language = useLanguage();
  const negative = wallet.balance < 0n;
  return (
    <li
      className={cn(
        'relative flex flex-col justify-between overflow-hidden rounded-card px-4.5 py-4 text-on-wallet',
        swiped ? 'h-34 w-62 flex-none snap-start' : 'h-37 min-w-0',
        look.fill,
        look.shadow,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute -top-14 -right-10 size-40 rounded-full bg-wallet-glow"
      />
      <span
        aria-hidden="true"
        className="absolute right-9 -bottom-18 size-32 rounded-full bg-wallet-glow-soft"
      />
      <span className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex size-6.5 flex-none items-center justify-center rounded-icon-sm bg-wallet-shade text-caption font-bold"
          >
            {Array.from(wallet.name)[0]?.toUpperCase()}
          </span>
          <span className="truncate text-small font-semibold">
            {wallet.name}
          </span>
        </span>
        <span className="inline-flex h-5 flex-none items-center rounded-kbd bg-wallet-shade px-[7px] text-overline tracking-normal">
          {WALLET_TYPE_LABELS[language][wallet.type]}
        </span>
      </span>
      <span className="relative flex min-w-0 flex-col gap-0.5">
        <span
          data-money=""
          className="truncate text-[20px] leading-[26px] font-bold tracking-[-0.02em] tabular-nums"
        >
          {negative ? '−' : ''}
          {formatVnd(negative ? -wallet.balance : wallet.balance)}
          <span className="ml-[3px] text-[length:max(11px,0.62em)] font-semibold tracking-normal text-wallet-text">
            ₫
          </span>
        </span>
        {wallet.last4 || moved !== undefined ? (
          <span className="flex items-center justify-between gap-2 text-overline font-medium tabular-nums">
            <span className="tracking-[0.14em] whitespace-nowrap text-wallet-text">
              {wallet.last4 ? lastDigits(wallet.last4) : null}
            </span>
            {moved === undefined ? null : (
              <span className="truncate tracking-normal text-on-wallet">
                {walletChange(moved, language)}
              </span>
            )}
          </span>
        ) : null}
      </span>
    </li>
  );
}

/** From 768px, beside the total: the way to S10 and a new wallet (ADR-065). */
export function WalletActions({ onAdd }: { onAdd: () => void }) {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <div className="flex items-center gap-1">
      <Link
        to={WALLETS_PATH}
        className="inline-flex min-h-8 items-center gap-0.5 rounded-badge text-small font-semibold whitespace-nowrap text-primary outline-hidden hover:underline focus-visible:shadow-halo-button"
      >
        {copy.manageWallets}
        <ChevronRight
          aria-hidden="true"
          className="size-3.5"
          strokeWidth={2.4}
        />
      </Link>
      <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-border" />
      <Button variant="secondary" size="sm" onClick={onAdd}>
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {copy.newWallet}
      </Button>
    </div>
  );
}

/**
 * The wallet cards as a block of their own, which no other read hides: swiped on
 * a phone under the band, a grid on a wider screen.
 */
export function WalletBlock({
  wallets,
  phone,
  moves,
}: {
  wallets: BlockData<readonly Wallet[]>;
  phone: boolean;
  moves?: Moves;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  if (wallets.data) {
    if (wallets.data.length === 0) return null;
    return phone ? (
      <div className="-mt-11">
        <WalletCards wallets={wallets.data} moves={moves} phone />
      </div>
    ) : (
      <WalletCards wallets={wallets.data} moves={moves} phone={false} />
    );
  }
  return wallets.failed ? (
    <BlockCard title={copy.wallets} className={cn(phone && 'px-4')}>
      <BlockError message={copy.walletsError} onRetry={wallets.retry} />
    </BlockCard>
  ) : (
    <div
      aria-label={copy.walletsLoading}
      className={
        phone ? '-mt-11 flex px-4' : 'grid grid-cols-2 gap-4 xl:grid-cols-4'
      }
    >
      {Array.from({ length: phone ? 1 : 4 }, (_, index) => (
        <Skeleton
          key={index}
          className={cn('rounded-card', phone ? 'h-34 w-62' : 'h-37')}
        />
      ))}
    </div>
  );
}

/** Swiped on a phone, with a dot for each card; a grid on a wider screen. */
function WalletCards({
  wallets,
  phone,
  moves,
}: {
  wallets: readonly Wallet[];
  phone: boolean;
  moves?: Moves;
}) {
  const [at, setAt] = useState(0);
  const copy = useCopy(OVERVIEW_COPY);
  if (!phone) {
    return (
      <ul
        aria-label={copy.wallets}
        className="grid grid-cols-2 gap-4 xl:grid-cols-4"
      >
        {wallets.map((wallet) => (
          <WalletCard
            key={wallet.id}
            wallet={wallet}
            moved={moves?.get(wallet.id)}
            swiped={false}
          />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      <ul
        aria-label={copy.wallets}
        className="flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none]"
        onScroll={(event) => {
          const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
          const most = scrollWidth - clientWidth;
          setAt(
            most > 0
              ? Math.round((scrollLeft / most) * (wallets.length - 1))
              : 0,
          );
        }}
      >
        {wallets.map((wallet) => (
          <WalletCard
            key={wallet.id}
            wallet={wallet}
            moved={moves?.get(wallet.id)}
            swiped
          />
        ))}
      </ul>
      {wallets.length > 1 ? (
        <div
          aria-hidden="true"
          data-testid="wallet-dots"
          className="flex justify-center gap-1.5"
        >
          {wallets.map((wallet, index) => (
            <span
              key={wallet.id}
              className={cn(
                'h-1.5 rounded-full',
                index === Math.min(at, wallets.length - 1)
                  ? 'w-4 bg-primary'
                  : 'w-1.5 bg-border-strong',
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
