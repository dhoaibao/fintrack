/** The total and one card for each wallet, as Main draws them (ADR-048). */
import { formatVnd, type Wallet } from '@fintrack/shared';
import { cn, Skeleton } from '@fintrack/ui';
import { useState } from 'react';
import { BlockCard, BlockError, type BlockData } from './block-parts.js';
import { OVERVIEW_COPY, WALLET_TYPE_LABELS } from './copy.js';
import { walletLook } from './visuals.js';

function WalletCard({ wallet, swiped }: { wallet: Wallet; swiped: boolean }) {
  const look = walletLook(wallet.type);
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
          {WALLET_TYPE_LABELS[wallet.type]}
        </span>
      </span>
      <span
        data-money=""
        className="relative truncate text-[20px] leading-[26px] font-bold tracking-[-0.02em] tabular-nums"
      >
        {negative ? '−' : ''}
        {formatVnd(negative ? -wallet.balance : wallet.balance)}
        <span className="ml-[3px] text-[length:max(11px,0.62em)] font-semibold tracking-normal text-wallet-text">
          ₫
        </span>
      </span>
    </li>
  );
}

/**
 * The wallet cards as a block of their own, which no other read hides: swiped on
 * a phone under the band, a grid on a wider screen.
 */
export function WalletBlock({
  wallets,
  phone,
}: {
  wallets: BlockData<readonly Wallet[]>;
  phone: boolean;
}) {
  if (wallets.data) {
    if (wallets.data.length === 0) return null;
    return phone ? (
      <div className="-mt-11">
        <WalletCards wallets={wallets.data} phone />
      </div>
    ) : (
      <WalletCards wallets={wallets.data} phone={false} />
    );
  }
  return wallets.failed ? (
    <BlockCard title={OVERVIEW_COPY.wallets} className={cn(phone && 'px-4')}>
      <BlockError
        message={OVERVIEW_COPY.walletsError}
        onRetry={wallets.retry}
      />
    </BlockCard>
  ) : (
    <div
      aria-label={OVERVIEW_COPY.walletsLoading}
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
}: {
  wallets: readonly Wallet[];
  phone: boolean;
}) {
  const [at, setAt] = useState(0);
  if (!phone) {
    return (
      <ul
        aria-label={OVERVIEW_COPY.wallets}
        className="grid grid-cols-2 gap-4 xl:grid-cols-4"
      >
        {wallets.map((wallet) => (
          <WalletCard key={wallet.id} wallet={wallet} swiped={false} />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      <ul
        aria-label={OVERVIEW_COPY.wallets}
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
          <WalletCard key={wallet.id} wallet={wallet} swiped />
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
