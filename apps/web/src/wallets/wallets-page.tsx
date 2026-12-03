/** Screen S10, the wallets of the workspace (ADR-065). */
import type { Wallet } from '@fintrack/shared';
import { AmountText, Button, Card, Skeleton, useToast } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  useActiveWorkspace,
  useReorderWalletsMutation,
  useWalletsQuery,
} from '../lib/workspace.js';
import { totalLabel } from '../overview/figures.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { activeCount, typeNames, WALLETS_COPY } from './copy.js';
import { WalletForm } from './wallet-form.js';
import { WalletList } from './wallet-list.js';

export function WalletsPage() {
  const workspace = useActiveWorkspace();
  const { workspaceId } = workspace;
  const phone = useMediaQuery(PHONE_QUERY);
  const query = useWalletsQuery(workspaceId);
  const wallets = query.data;
  const { openAddTransaction } = useTransactionModal();
  // The wallet of the form that closes stays, so that the form keeps its words.
  const [form, setForm] = useState<{ open: boolean; wallet?: Wallet }>({
    open: false,
  });
  const ready = Boolean(workspaceId && wallets);
  const failed = !wallets && (query.isError || workspace.isError);

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 md:gap-6">
      <PageHeader
        phone={phone}
        count={wallets?.length}
        onAdd={ready ? () => setForm({ open: true }) : undefined}
        onTransfer={ready ? () => openAddTransaction('transfer') : undefined}
      />
      {wallets && workspaceId ? (
        <>
          <Summary wallets={wallets} phone={phone} />
          <Ordered
            workspaceId={workspaceId}
            wallets={wallets}
            phone={phone}
            onEdit={(wallet) => setForm({ open: true, wallet })}
          />
          <WalletForm
            open={form.open}
            onOpenChange={(open) => setForm((last) => ({ ...last, open }))}
            workspaceId={workspaceId}
            wallet={form.wallet}
          />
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
  count,
  onAdd,
  onTransfer,
}: {
  phone: boolean;
  count: number | undefined;
  /** Left out while it cannot act. */
  onAdd?: () => void;
  onTransfer?: () => void;
}) {
  const navigate = useNavigate();

  if (phone) {
    return (
      <header className="flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={WALLETS_COPY.back}
          onClick={() => void navigate({ to: '/' })}
          className="[&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {WALLETS_COPY.title}
        </h1>
        <Button
          size="icon-lg"
          aria-label={WALLETS_COPY.add}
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
          aria-label={WALLETS_COPY.crumbs}
          className="flex items-center gap-1.5 text-small leading-[19px] text-text-muted"
        >
          <Link
            to="/"
            className="rounded-badge outline-hidden hover:underline focus-visible:shadow-halo-button"
          >
            {WALLETS_COPY.crumbParent}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5" />
          <span aria-current="page" className="font-semibold text-text-2">
            {WALLETS_COPY.title}
          </span>
        </nav>
        <h1 className="text-h1 text-text">{WALLETS_COPY.title}</h1>
        <p className="min-h-5 text-body text-text-muted">
          {count === undefined ? null : activeCount(count)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={!onTransfer} onClick={onTransfer}>
          <ArrowLeftRight
            aria-hidden="true"
            className="size-4"
            strokeWidth={2.2}
          />
          {WALLETS_COPY.transfer}
        </Button>
        <Button disabled={!onAdd} onClick={onAdd}>
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {WALLETS_COPY.add}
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
  note?: string;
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

/** The counted wallets: all of them, those for daily use, and the savings. */
function Summary({
  wallets,
  phone,
}: {
  wallets: readonly Wallet[];
  phone: boolean;
}) {
  const counted = wallets.filter((wallet) => wallet.includeInNetWorth);
  const daily = counted.filter((wallet) => wallet.type !== 'savings');
  const total = (
    <Figure label={totalLabel(counted.length)} amount={sum(counted)} />
  );
  if (phone) return total;
  return (
    <div className="grid grid-cols-3 gap-4">
      {total}
      <Figure
        label={WALLETS_COPY.daily}
        amount={sum(daily)}
        note={typeNames(daily)}
      />
      <Figure
        label={WALLETS_COPY.savings}
        amount={sum(counted.filter((wallet) => wallet.type === 'savings'))}
      />
    </div>
  );
}

function Ordered({
  workspaceId,
  wallets,
  phone,
  onEdit,
}: {
  workspaceId: string;
  wallets: readonly Wallet[];
  phone: boolean;
  onEdit: (wallet: Wallet) => void;
}) {
  const reorder = useReorderWalletsMutation(workspaceId);
  const { toast } = useToast();

  function put(ids: string[]) {
    reorder.mutate(ids, {
      onError: () =>
        toast({
          tone: 'error',
          title: WALLETS_COPY.orderFailed,
          action: { label: WALLETS_COPY.retry, onClick: () => put(ids) },
        }),
    });
  }

  return (
    <WalletList
      wallets={wallets}
      phone={phone}
      disabled={reorder.isPending}
      onReorder={put}
      onEdit={onEdit}
    />
  );
}

function Loading() {
  return (
    <div
      role="status"
      aria-label={WALLETS_COPY.loading}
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
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <p role="alert" className="text-body font-semibold text-text">
        {WALLETS_COPY.loadError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {WALLETS_COPY.retry}
      </Button>
    </Card>
  );
}
