import type { Category, PendingListItem, Wallet } from '@fintrack/shared';
import { Button, RedesignScope, useToast } from '@fintrack/ui';
import { Check } from 'lucide-react';
import { useRef, useState } from 'react';
import { ApiRequestError } from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import {
  useConfirmPendingItemMutation,
  useDiscardPendingItemMutation,
  usePendingItemsQuery,
} from '../lib/workspace.js';
import {
  draftFromPending,
  isReady,
  toConfirmInput,
  type DraftItem,
} from '../quick-add/draft.js';
import { describeQuickAddError } from '../quick-add/errors.js';
import { ItemCard } from '../quick-add/item-card.js';
import { useIsMobileViewport } from './transaction-detail.js';

const GONE = 'Khoản này không còn chờ xác nhận';

/** The record without one key. */
function without<T>(record: Record<string, T>, key: string) {
  const rest = { ...record };
  delete rest[key];
  return rest;
}

const keyOf = ({ parseId, index }: PendingListItem) => `${parseId}:${index}`;

/**
 * Items that quick add saved without: the ones that waited for a category, a
 * wallet, or an answer. Not a transaction until confirmed (ADR-031).
 */
export function PendingItems({
  workspaceId,
  timezone,
  wallets,
  categories,
}: {
  workspaceId: string;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
}) {
  const query = usePendingItemsQuery(workspaceId);
  const confirmMutation = useConfirmPendingItemMutation(workspaceId);
  const discardMutation = useDiscardPendingItemMutation(workspaceId);
  const { toast } = useToast();
  const isMobile = useIsMobileViewport();
  // What the user changed on a card, until it is confirmed or discarded.
  const [edits, setEdits] = useState<Record<string, DraftItem>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  // Covers a second press before the screen shows the first one.
  const busyNow = useRef(new Set<string>());

  const items = query.data ?? [];
  if (items.length === 0) {
    const error = query.error;
    // A refusal that says nothing is wrong with the server stays unseen.
    const failed =
      error !== null &&
      (!(error instanceof ApiRequestError) || error.status >= 500);
    return failed ? (
      <RedesignScope>
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-small font-semibold text-text shadow-card"
        >
          <span>Không tải được các khoản cần xác nhận.</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void query.refetch()}
            className="shrink-0 max-md:h-11"
          >
            Thử lại
          </Button>
        </div>
      </RedesignScope>
    ) : null;
  }

  const today = getTodayIsoDate(timezone);

  /** A wallet or a category that is no longer in the lists shows as empty. */
  function draftOf(item: PendingListItem): DraftItem {
    const draft = edits[keyOf(item)] ?? draftFromPending(item);
    return {
      ...draft,
      walletId: wallets.some(({ id }) => id === draft.walletId)
        ? draft.walletId
        : null,
      categoryId: categories.some(({ id }) => id === draft.categoryId)
        ? draft.categoryId
        : null,
    };
  }

  function settle(key: string) {
    busyNow.current.delete(key);
    setBusy(new Set(busyNow.current));
  }

  function start(key: string): boolean {
    if (busyNow.current.has(key)) return false;
    busyNow.current.add(key);
    setBusy(new Set(busyNow.current));
    setErrors((current) => without(current, key));
    return true;
  }

  function forget(key: string) {
    setEdits((current) => without(current, key));
  }

  /** The item is no longer waiting: the list is read again by the mutation. */
  function failed(key: string, cause: unknown) {
    if (cause instanceof ApiRequestError && cause.status === 404) {
      forget(key);
      toast({ tone: 'compact', title: GONE });
      return;
    }
    setErrors((current) => ({
      ...current,
      [key]: describeQuickAddError(cause),
    }));
  }

  async function confirm(item: PendingListItem, draft: DraftItem) {
    const key = keyOf(item);
    if (!isReady(draft) || !start(key)) return;
    try {
      await confirmMutation.mutateAsync({
        parseId: item.parseId,
        index: item.index,
        input: toConfirmInput(draft),
      });
      forget(key);
      toast({ tone: 'compact', title: 'Đã lưu 1 giao dịch' });
    } catch (cause) {
      failed(key, cause);
    } finally {
      settle(key);
    }
  }

  async function discard(item: PendingListItem) {
    const key = keyOf(item);
    if (!start(key)) return;
    try {
      await discardMutation.mutateAsync({
        parseId: item.parseId,
        index: item.index,
      });
      forget(key);
      toast({ tone: 'compact', title: 'Đã bỏ 1 khoản chờ' });
    } catch (cause) {
      failed(key, cause);
    } finally {
      settle(key);
    }
  }

  return (
    <section
      aria-labelledby="pending-items-title"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <h2 id="pending-items-title" className="text-h2 text-text">
            Cần xác nhận
          </h2>
          <span className="inline-flex h-5.5 items-center rounded-badge bg-warning-soft px-2 text-caption font-semibold whitespace-nowrap text-warning">
            {items.length} khoản
          </span>
        </div>
        <p className="text-small text-text-muted">
          Chưa tính vào số dư và tổng thu chi cho tới khi bạn lưu.
        </p>
      </div>
      {/* The cards keep their look, so they keep the ink they are drawn in
          and take none from the redesigned page around them. */}
      <ul className="grid grid-cols-1 items-start gap-3 text-foreground md:grid-cols-2">
        {items.map((item) => {
          const key = keyOf(item);
          const draft = draftOf(item);
          const working = busy.has(key);
          return (
            <ItemCard
              key={key}
              draft={draft}
              today={today}
              categories={categories}
              wallets={wallets}
              compact={isMobile}
              hint={null}
              onChange={(next) => {
                setErrors((current) => without(current, key));
                setEdits((current) => ({ ...current, [key]: next }));
              }}
              onRemove={working ? undefined : () => void discard(item)}
            >
              {errors[key] ? (
                <p
                  role="alert"
                  className="text-small font-medium text-danger-fg"
                >
                  {errors[key]}
                </p>
              ) : null}
              <Button
                size="sm"
                onClick={() => void confirm(item, draft)}
                disabled={!isReady(draft) || working}
                loading={working}
                className="font-bold max-lg:h-11 lg:self-end"
              >
                {working ? null : (
                  <Check
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.6}
                  />
                )}
                Lưu giao dịch
              </Button>
            </ItemCard>
          );
        })}
      </ul>
    </section>
  );
}
