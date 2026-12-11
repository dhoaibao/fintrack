/** Screen S10, the wallets of the workspace (ADR-065, ADR-066). */
import type { Wallet } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Skeleton,
  useToast,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { moveId } from '../ai-providers/order.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { isActive } from '../lib/wallets.js';
import {
  useActiveWorkspace,
  useOverviewInsightsQuery,
  useReorderWalletsMutation,
  useRestoreWalletMutation,
  useWalletsQuery,
} from '../lib/workspace.js';
import { getCurrentYearMonth } from '../lib/date.js';
import { totalLabel } from '../overview/figures.js';
import { TotalChange, type Change } from '../overview/total-change.js';
import { ACCOUNT_PATH } from '../settings/path.js';
import { movesOf, type Moves } from '../overview/wallets.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { ArchiveDialog } from './archive-dialog.js';
import { ArchivedList } from './archived-list.js';
import { ARCHIVE_COPY, typeNames, WALLETS_COPY } from './copy.js';
import { WalletForm } from './wallet-form.js';
import { openerId, WalletList } from './wallet-list.js';

export function WalletsPage() {
  const workspace = useActiveWorkspace();
  const { workspaceId, timezone } = workspace;
  const owner = workspace.workspace?.role === 'owner';
  const phone = useMediaQuery(PHONE_QUERY);
  const copy = useCopy(WALLETS_COPY);
  const archiveCopy = useCopy(ARCHIVE_COPY);
  const query = useWalletsQuery(workspaceId);
  const wallets = query.data;
  // What moved comes with the figures of the overview, and only for this month:
  // a list that was read before is drawn without it.
  const insights = useOverviewInsightsQuery(workspaceId).data;
  const changes =
    insights?.month === getCurrentYearMonth(timezone)
      ? insights.changes
      : undefined;
  const { openAddTransaction } = useTransactionModal();
  // The wallet of the form that closes stays, so that the form keeps its words.
  const [form, setForm] = useState<{ open: boolean; wallet?: Wallet }>({
    open: false,
  });
  const [asked, setAsked] = useState<{ open: boolean; wallet?: Wallet }>({
    open: false,
  });
  const archivedHeading = useRef<HTMLHeadingElement>(null);
  // The row of an archived wallet is gone, so the focus goes to where it went.
  const archived = useRef(false);
  const { toast } = useToast();
  const ready = Boolean(workspaceId && wallets);
  const failed = !wallets && (query.isError || workspace.isError);
  const active = wallets?.filter(isActive);
  const gone = wallets?.filter((wallet) => !isActive(wallet));

  function ask(wallet: Wallet) {
    archived.current = false;
    setAsked({ open: true, wallet });
  }

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 md:gap-6">
      <PageHeader
        phone={phone}
        counts={active && copy.counts(active.length, gone!.length)}
        onAdd={ready ? () => setForm({ open: true }) : undefined}
        onTransfer={ready ? () => openAddTransaction('transfer') : undefined}
      />
      {wallets && workspaceId ? (
        <>
          <Summary wallets={wallets} phone={phone} change={changes?.total} />
          <Ordered
            workspaceId={workspaceId}
            wallets={wallets}
            moves={changes && movesOf(changes)}
            reread={async () => (await query.refetch()).data}
            phone={phone}
            onEdit={(wallet) => setForm({ open: true, wallet })}
            onArchive={owner && !phone ? ask : undefined}
          />
          {gone!.length > 0 ? (
            <Archived
              ref={archivedHeading}
              workspaceId={workspaceId}
              wallets={gone!}
              timezone={timezone}
              phone={phone}
              owner={owner}
            />
          ) : null}
          <WalletForm
            open={form.open}
            onOpenChange={(open) => setForm((last) => ({ ...last, open }))}
            workspaceId={workspaceId}
            wallet={form.wallet}
            onArchive={owner && phone ? ask : undefined}
          />
          {asked.wallet ? (
            <ArchiveDialog
              open={asked.open}
              wallet={asked.wallet}
              workspaceId={workspaceId}
              onClose={() => setAsked((last) => ({ ...last, open: false }))}
              onArchived={(wallet) => {
                archived.current = true;
                setAsked((last) => ({ ...last, open: false }));
                toast({
                  tone: 'compact',
                  title: archiveCopy.archivedToast(wallet.name),
                });
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (archived.current) archivedHeading.current?.focus();
                else {
                  document.getElementById(openerId(asked.wallet!.id))?.focus();
                }
              }}
            />
          ) : null}
        </>
      ) : failed ? (
        <LoadError
          onRetry={() =>
            void (workspaceId ? query.refetch() : workspace.refetch())
          }
        />
      ) : (
        <Loading />
      )}
    </section>
  );
}

/**
 * From 768px the way here, the title, and the actions; on a phone the header of
 * a sub-page. Neither waits for the wallets.
 */
function PageHeader({
  phone,
  counts,
  onAdd,
  onTransfer,
}: {
  phone: boolean;
  counts: string | undefined;
  /** Left out while it cannot act. */
  onAdd?: () => void;
  onTransfer?: () => void;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const copy = useCopy(WALLETS_COPY);

  if (phone) {
    return (
      <header className="flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={copy.back}
          // Back where the person came from, else "Tài khoản", the phone's way
          // here (ADR-084).
          onClick={() => {
            if (router.history.canGoBack()) router.history.back();
            else void navigate({ to: ACCOUNT_PATH });
          }}
          className="[&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {copy.title}
        </h1>
        <Button
          size="icon-lg"
          aria-label={copy.add}
          disabled={!onAdd}
          onClick={onAdd}
          className="[&_svg]:size-[17px]"
        >
          <Plus aria-hidden="true" strokeWidth={2.2} />
        </Button>
      </header>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <nav
          aria-label={copy.crumbs}
          className="flex items-center gap-1.5 text-small leading-[19px] text-text-muted"
        >
          <Link
            to="/"
            className="rounded-badge outline-hidden hover:underline focus-visible:shadow-halo-button"
          >
            {copy.crumbParent}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5" />
          <span aria-current="page" className="font-semibold text-text-2">
            {copy.title}
          </span>
        </nav>
        <h1 className="text-h1 text-text">{copy.title}</h1>
        <p className="min-h-5 text-body text-text-muted">{counts}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={!onTransfer} onClick={onTransfer}>
          <ArrowLeftRight
            aria-hidden="true"
            className="size-4"
            strokeWidth={2.2}
          />
          {copy.transfer}
        </Button>
        <Button disabled={!onAdd} onClick={onAdd}>
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {copy.add}
        </Button>
      </div>
    </header>
  );
}

const sum = (wallets: readonly Wallet[]) =>
  wallets.reduce((total, wallet) => total + wallet.balance, 0n);

function Figure({
  label,
  amount,
  note,
}: {
  label: string;
  amount: bigint;
  note?: ReactNode;
}) {
  return (
    <section aria-label={label} className="flex min-w-0">
      <Card className="flex min-w-0 flex-1 flex-col gap-1.5 max-md:p-4">
        <span className="text-small leading-[19px] text-text-muted">
          {label}
        </span>
        <AmountText
          amount={amount}
          className="truncate text-amount leading-9 text-text"
        />
        {note ? (
          <span className="text-caption leading-[17px] font-medium text-text-muted">
            {note}
          </span>
        ) : null}
      </Card>
    </section>
  );
}

/**
 * The counted wallets: all of them, those for daily use, and the savings. An
 * archive changes no figure, so an archived one that is counted stays in the
 * sums; only the counts and the type names leave it out (ADR-066).
 */
function Summary({
  wallets,
  phone,
  change,
}: {
  wallets: readonly Wallet[];
  phone: boolean;
  /** Left out while it is read, or where there was no total to compare with. */
  change?: Change | null;
}) {
  const copy = useCopy(WALLETS_COPY);
  const language = useLanguage();
  const counted = wallets.filter((wallet) => wallet.includeInNetWorth);
  const daily = counted.filter((wallet) => wallet.type !== 'savings');
  const total = (
    <Figure
      label={totalLabel(counted.filter(isActive).length, language)}
      amount={sum(counted)}
      note={change ? <TotalChange change={change} short={phone} /> : null}
    />
  );
  if (phone) return total;
  return (
    <div className="grid grid-cols-3 gap-4">
      {total}
      <Figure
        label={copy.daily}
        amount={sum(daily)}
        note={typeNames(daily.filter(isActive), language)}
      />
      <Figure
        label={copy.savings}
        amount={sum(counted.filter((wallet) => wallet.type === 'savings'))}
      />
    </div>
  );
}

/** Where one wallet was put: in the place of another. */
interface Move {
  id: string;
  over: string;
}

function Ordered({
  workspaceId,
  wallets,
  moves,
  reread,
  phone,
  onEdit,
  onArchive,
}: {
  workspaceId: string;
  /** Every wallet, the archived ones too: an order names them all. */
  wallets: readonly Wallet[];
  moves?: Moves;
  /** The list read again, or what was read before if that fails. */
  reread: () => Promise<Wallet[] | undefined>;
  phone: boolean;
  onEdit: (wallet: Wallet) => void;
  onArchive?: (wallet: Wallet) => void;
}) {
  const reorder = useReorderWalletsMutation(workspaceId);
  const copy = useCopy(WALLETS_COPY);
  const { toast } = useToast();

  function put(move: Move, latest: readonly Wallet[]) {
    const ids = latest.filter(isActive).map((wallet) => wallet.id);
    const next = moveId(ids, move.id, move.over);
    // A wallet of the move is gone: there is nothing left to put.
    if (!next) return;
    const rest = latest.filter((wallet) => !isActive(wallet));
    reorder.mutate([...next, ...rest.map((wallet) => wallet.id)], {
      onError: () =>
        toast({
          tone: 'error',
          title: copy.orderFailed,
          action: {
            label: copy.retry,
            // The list may have changed since: the move is made in what is
            // there now.
            onClick: () =>
              void reread().then((now) => {
                if (now) put(move, now);
              }),
          },
        }),
    });
  }

  return (
    <WalletList
      wallets={wallets.filter(isActive)}
      moves={moves}
      phone={phone}
      disabled={reorder.isPending}
      onMove={(id, over) => put({ id, over }, wallets)}
      onEdit={onEdit}
      onArchive={onArchive}
    />
  );
}

function Archived({
  ref,
  workspaceId,
  wallets,
  timezone,
  phone,
  owner,
}: {
  ref: Ref<HTMLHeadingElement>;
  workspaceId: string;
  wallets: readonly Wallet[];
  timezone: string;
  phone: boolean;
  owner: boolean;
}) {
  const restore = useRestoreWalletMutation(workspaceId);
  const archiveCopy = useCopy(ARCHIVE_COPY);
  const { toast } = useToast();

  function put(wallet: Wallet) {
    restore.mutate(wallet.id, {
      onSuccess: () =>
        toast({
          tone: 'compact',
          title: archiveCopy.restoredToast(wallet.name),
        }),
      onError: () =>
        toast({
          tone: 'error',
          title: archiveCopy.restoreFailed,
          action: { label: archiveCopy.retry, onClick: () => put(wallet) },
        }),
    });
  }

  return (
    <ArchivedList
      ref={ref}
      wallets={wallets}
      timezone={timezone}
      phone={phone}
      onRestore={owner ? put : undefined}
      restoring={restore.isPending}
    />
  );
}

function Loading() {
  const copy = useCopy(WALLETS_COPY);
  return (
    <div
      role="status"
      aria-label={copy.loading}
      className="flex flex-col gap-3 md:gap-6"
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28 rounded-card" />
        <Skeleton className="h-28 rounded-card max-md:hidden" />
        <Skeleton className="h-28 rounded-card max-md:hidden" />
      </div>
      <Card padding="none" className="flex flex-col gap-3 p-4 md:p-5">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-14 w-full rounded-icon" />
        ))}
      </Card>
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(WALLETS_COPY);
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <p role="alert" className="text-body font-semibold text-text">
        {copy.loadError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {copy.retry}
      </Button>
    </Card>
  );
}
