/** The wallets of S10 in their order, which the grip of a row changes. */
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Wallet } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Menu,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Archive, Ellipsis, GripVertical, Pencil } from 'lucide-react';
import { useId } from 'react';
import { Badge } from '../overview/block-parts.js';
import { WALLET_TYPE_LABELS, walletChange } from '../overview/copy.js';
import type { Moves } from '../overview/wallets.js';
import { ARCHIVE_COPY, lastDigits, WALLETS_COPY } from './copy.js';
import { WalletTile } from './wallet-tile.js';

/** What a screen reader hears, with names and places instead of ids. */
function announcements(
  wallets: readonly Wallet[],
  copy: (typeof WALLETS_COPY)['vi'],
): Announcements {
  const nameOf = (id: UniqueIdentifier) =>
    wallets.find((wallet) => wallet.id === id)?.name ?? copy.name;
  const placeOf = (id: UniqueIdentifier) =>
    copy.place(
      wallets.findIndex((wallet) => wallet.id === id) + 1,
      wallets.length,
    );
  return {
    onDragStart: ({ active }) =>
      copy.picked(nameOf(active.id), placeOf(active.id)),
    onDragOver: ({ active, over }) =>
      over
        ? copy.movedOver(nameOf(active.id), placeOf(over.id))
        : copy.outside(nameOf(active.id)),
    onDragEnd: ({ active, over }) =>
      over
        ? copy.dropped(nameOf(active.id), placeOf(over.id))
        : copy.putBack(nameOf(active.id)),
    onDragCancel: ({ active }) => copy.cancelled(nameOf(active.id)),
  };
}

/** The control of a row that an archive starts from, for the focus after it. */
export const openerId = (walletId: string) => `wallet-opener-${walletId}`;

// The widths that the headings share with the rows, from 1024px. Below 1280px
// they are narrower, so that the name keeps its room.
const TYPE_CELL = 'w-26 flex-none max-lg:hidden xl:w-30';
const DIGITS_CELL = 'w-22 flex-none max-lg:hidden xl:w-28';
const BALANCE_CELL = 'w-40 flex-none text-right lg:w-34 xl:w-40';
const CHANGE_CELL = 'w-32 flex-none text-right max-lg:hidden';
const COLUMN_GAP = 'lg:gap-3 xl:gap-4';

/** What moved in a wallet since day 1: only a gain is colored (ADR-069). */
function Moved({
  amount,
  phone,
  className,
}: {
  amount: bigint;
  phone: boolean;
  className?: string;
}) {
  const language = useLanguage();
  return (
    <span
      className={cn(
        'text-caption font-semibold whitespace-nowrap tabular-nums',
        amount > 0n
          ? 'text-success'
          : amount < 0n && !phone
            ? 'text-text-2'
            : 'text-text-muted',
        className,
      )}
    >
      {walletChange(amount, language)}
    </span>
  );
}

function Names({ wallet, phone }: { wallet: Wallet; phone: boolean }) {
  const copy = useCopy(WALLETS_COPY);
  const type = useCopy(WALLET_TYPE_LABELS)[wallet.type];
  const digits = wallet.last4
    ? lastDigits(wallet.last4)
    : wallet.type === 'cash'
      ? copy.noDigits
      : null;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-px">
      <span className="truncate text-body font-semibold text-text">
        {wallet.name}
      </span>
      {/* From 1024px the type and the digits have columns of their own. A long
          balance makes this line wrap: the digits must not be cut off. */}
      <span
        className={cn(
          'text-caption font-medium text-text-muted',
          !phone && 'lg:hidden',
        )}
      >
        {type}
        {digits ? (
          <>
            {' · '}
            <span className="whitespace-nowrap">{digits}</span>
          </>
        ) : null}
      </span>
      {wallet.includeInNetWorth ? null : (
        <span className="text-caption font-medium text-text-muted">
          {copy.uncounted}
        </span>
      )}
    </span>
  );
}

function WalletRow({
  wallet,
  moved,
  phone,
  disabled,
  onEdit,
  onArchive,
}: {
  wallet: Wallet;
  /** Left out while it is read. */
  moved?: bigint;
  phone: boolean;
  disabled: boolean;
  onEdit: (wallet: Wallet) => void;
  /** Left out where the row offers no archive. */
  onArchive?: (wallet: Wallet) => void;
}) {
  const copy = useCopy(WALLETS_COPY);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: wallet.id,
    disabled,
    attributes: { roleDescription: copy.dragRole },
  });
  const detailsId = useId();
  const archiveCopy = useCopy(ARCHIVE_COPY);
  const typeLabels = useCopy(WALLET_TYPE_LABELS);
  const balance = (
    <AmountText amount={wallet.balance} className="text-body font-bold" />
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'flex min-h-17 items-center gap-3 border-t border-border bg-surface py-2 first:border-t-0 max-md:gap-2',
        COLUMN_GAP,
        isDragging && 'relative z-10 rounded-icon-sm shadow-overlay',
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={copy.gripLabel(wallet.name)}
        className={cn(
          // A press and hold starts a drag, so it must not select text.
          'flex size-8 flex-none cursor-grab touch-manipulation items-center justify-center rounded-icon-sm text-text-muted outline-hidden select-none [-webkit-touch-callout:none] focus-visible:shadow-halo-button aria-disabled:cursor-default max-md:-mr-2 max-md:-ml-3 max-md:size-11',
          isDragging && 'cursor-grabbing',
        )}
      >
        <GripVertical aria-hidden="true" className="size-4" strokeWidth={2} />
      </button>
      {phone ? (
        <button
          type="button"
          id={openerId(wallet.id)}
          aria-label={copy.editLabel(wallet.name)}
          // The name says what a press does; the rest of the row describes it.
          aria-describedby={detailsId}
          onClick={() => onEdit(wallet)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 self-stretch rounded-icon-sm text-left outline-hidden focus-visible:shadow-halo-button"
        >
          <WalletTile wallet={wallet} />
          <span
            id={detailsId}
            className="flex min-w-0 flex-1 items-center gap-2.5"
          >
            <Names wallet={wallet} phone />
            <span className="flex flex-none flex-col items-end gap-px">
              {balance}
              {moved === undefined ? null : <Moved amount={moved} phone />}
            </span>
          </span>
        </button>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <WalletTile wallet={wallet} />
            <Names wallet={wallet} phone={false} />
          </span>
          <span className={TYPE_CELL}>
            <Badge tone="plain">{typeLabels[wallet.type]}</Badge>
          </span>
          <span
            className={cn(
              DIGITS_CELL,
              'text-small tracking-[0.04em] text-text-2 tabular-nums',
            )}
          >
            {wallet.last4 ? lastDigits(wallet.last4) : '—'}
          </span>
          <span className={cn(BALANCE_CELL, 'flex flex-col items-end gap-px')}>
            {balance}
            {moved === undefined ? null : (
              <Moved amount={moved} phone={false} className="lg:hidden" />
            )}
          </span>
          <span className={CHANGE_CELL}>
            {moved === undefined ? null : (
              <Moved amount={moved} phone={false} />
            )}
          </span>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={copy.editLabel(wallet.name)}
            onClick={() => onEdit(wallet)}
          >
            <Pencil aria-hidden="true" strokeWidth={2} />
          </Button>
          {onArchive ? (
            <Menu
              label={copy.menuLabel(wallet.name)}
              align="end"
              trigger={
                <Button
                  id={openerId(wallet.id)}
                  variant="secondary"
                  size="icon-sm"
                  aria-label={copy.moreLabel(wallet.name)}
                  className="-ml-1 lg:-ml-2"
                >
                  <Ellipsis aria-hidden="true" strokeWidth={2} />
                </Button>
              }
              items={[
                {
                  key: 'archive',
                  label: archiveCopy.action,
                  icon: <Archive />,
                  onSelect: () => onArchive(wallet),
                },
              ]}
            />
          ) : null}
        </>
      )}
    </li>
  );
}

export function WalletList({
  wallets,
  moves,
  phone,
  disabled,
  onMove,
  onEdit,
  onArchive,
}: {
  wallets: readonly Wallet[];
  moves?: Moves;
  phone: boolean;
  /** While a new order is on its way. */
  disabled: boolean;
  /** The wallet `id` was put where the wallet `over` stood. */
  onMove: (id: string, over: string) => void;
  onEdit: (wallet: Wallet) => void;
  onArchive?: (wallet: Wallet) => void;
}) {
  const sensors = useSensors(
    // The distance lets a click, and the delay a swipe, not start a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = wallets.map(({ id }) => id);
  const copy = useCopy(WALLETS_COPY);

  return (
    <Card padding="none" className="px-4 py-0.5 md:px-5 md:pt-5 md:pb-2">
      {phone ? null : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-card-title text-text">{copy.active}</h2>
            <span className="text-caption font-medium text-text-muted">
              {copy.orderHint}
            </span>
          </div>
          <div
            aria-hidden="true"
            className={cn(
              'flex items-center pt-3 pb-1 text-overline text-text-muted uppercase max-lg:hidden',
              COLUMN_GAP,
            )}
          >
            <span className="w-8 flex-none" />
            <span className="flex-1">{copy.name}</span>
            <span className={TYPE_CELL}>{copy.type}</span>
            <span className={DIGITS_CELL}>{copy.digits}</span>
            <span className={BALANCE_CELL}>{copy.balance}</span>
            <span className={CHANGE_CELL}>{copy.change}</span>
            <span className="w-8 flex-none" />
            {onArchive ? <span className="-ml-2 w-8 flex-none" /> : null}
          </div>
        </>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: { draggable: copy.dragHelp },
          announcements: announcements(wallets, copy),
        }}
        onDragEnd={({ active, over }) => {
          if (over && over.id !== active.id) {
            onMove(String(active.id), String(over.id));
          }
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul aria-label={copy.active}>
            {wallets.map((wallet) => (
              <WalletRow
                key={wallet.id}
                wallet={wallet}
                moved={moves?.get(wallet.id)}
                phone={phone}
                disabled={disabled}
                onEdit={onEdit}
                onArchive={onArchive}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </Card>
  );
}
