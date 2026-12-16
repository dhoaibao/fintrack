/** "Đã lưu trữ" of S10 (ADR-066). */
import type { Wallet } from '@fintrack/shared';
import { AmountText, Button, Card, cn, useCopy } from '@fintrack/ui';
import { ChevronRight } from 'lucide-react';
import { forwardRef, useId, useState } from 'react';
import { toFormDateTimeParts } from '../lib/date.js';
import { Badge } from '../overview/block-parts.js';
import { WALLET_TYPE_LABELS } from '../overview/copy.js';
import { ARCHIVE_COPY, lastDigits } from './copy.js';
import { WalletTile } from './wallet-tile.js';

/** The ref is the button that opens the list, which takes the focus. */
export const ArchivedList = forwardRef<
  HTMLButtonElement,
  {
    wallets: readonly Wallet[];
    timezone: string;
    phone: boolean;
    /** Left out for a member, who cannot restore. */
    onRestore?: (wallet: Wallet) => void;
    /** While a restore is on its way. */
    restoring: boolean;
  }
>(function ArchivedList(
  { wallets, timezone, phone, onRestore, restoring },
  toggle,
) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const copy = useCopy(ARCHIVE_COPY);
  const typeLabels = useCopy(WALLET_TYPE_LABELS);
  const rows = wallets.map((wallet) => (
    <li
      key={wallet.id}
      className="flex min-h-16 items-center gap-3 border-t border-border py-2 first:border-t-0 lg:gap-4"
    >
      {/* Where the grip of an active row stands. */}
      {phone ? null : <span aria-hidden="true" className="w-8 flex-none" />}
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex-none opacity-60">
          <WalletTile wallet={wallet} />
        </span>
        <span className="flex min-w-0 flex-col gap-px">
          <span className="truncate text-body font-semibold text-text">
            {wallet.name}
          </span>
          <span className="text-caption font-medium text-text-muted">
            {copy.archivedIn(
              toFormDateTimeParts(wallet.archivedAt!, timezone).date,
            )}{' '}
            {/* The type moves to the next line whole. */}
            <span className={cn('whitespace-nowrap', !phone && 'lg:hidden')}>
              {`· ${typeLabels[wallet.type]}`}
            </span>
          </span>
        </span>
      </span>
      {phone ? null : (
        <>
          <span className="w-30 flex-none max-lg:hidden">
            <Badge tone="plain">{typeLabels[wallet.type]}</Badge>
          </span>
          <span className="w-28 flex-none text-small tracking-[0.04em] text-text-2 tabular-nums max-lg:hidden">
            {wallet.last4 ? lastDigits(wallet.last4) : '—'}
          </span>
        </>
      )}
      <span className={cn('flex-none text-right', !phone && 'lg:w-40')}>
        <AmountText amount={wallet.balance} className="text-body font-bold" />
      </span>
      {onRestore ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={copy.restoreLabel(wallet.name)}
          disabled={restoring}
          onClick={() => onRestore(wallet)}
          className="flex-none max-md:h-11"
        >
          {copy.restore}
        </Button>
      ) : null}
    </li>
  ));

  const title = (
    <h2
      className={
        phone
          ? 'text-small font-semibold text-text-muted'
          : 'text-card-title text-text'
      }
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex w-full cursor-pointer items-center justify-between gap-3 text-left outline-hidden focus-visible:shadow-halo-button',
          phone ? 'min-h-11 rounded-control px-1' : 'rounded-badge',
        )}
      >
        {copy.section}
        <ChevronRight
          aria-hidden="true"
          className={cn(
            'size-4 flex-none text-text-muted',
            open && 'rotate-90',
          )}
          strokeWidth={2.4}
        />
      </button>
    </h2>
  );
  const list = <ul aria-label={copy.section}>{rows}</ul>;

  if (phone) {
    return (
      <>
        {title}
        {open ? (
          <Card id={bodyId} padding="none" className="px-4 py-0.5">
            {list}
          </Card>
        ) : null}
      </>
    );
  }
  return (
    <Card padding="none" className={cn('px-5 pt-5', open ? 'pb-2' : 'pb-5')}>
      {title}
      {open ? (
        <div id={bodyId}>
          <p className="pt-0.5 pb-2 text-small text-text-muted">
            {copy.sectionNote}
          </p>
          {list}
        </div>
      ) : null}
    </Card>
  );
});
