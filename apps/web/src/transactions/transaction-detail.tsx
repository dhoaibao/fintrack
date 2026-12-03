import {
  isAdjustment,
  type Category,
  type Transaction,
  type Wallet,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  cn,
} from '@fintrack/ui';
import { ChevronLeft, Pencil, Trash2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDateTimeInZone } from '../lib/date.js';
import {
  amountKindOf,
  isPlainAmount,
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
} from './category-visuals.js';
import { DetailMenu } from './transaction-menu.js';

interface TransactionDetailBodyProps {
  transaction: Transaction;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
}

const KIND_LABELS = {
  expense: 'Chi',
  income: 'Thu',
  transfer: 'Chuyển ví',
  adjustment_in: 'Điều chỉnh',
  adjustment_out: 'Điều chỉnh',
} as const;

const BADGE =
  'inline-flex h-5 items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap';

function TransactionDetailBody({
  transaction,
  categoryById,
  walletById,
  timezone,
}: TransactionDetailBodyProps) {
  const { Icon, tint } = getTransactionVisual(transaction, categoryById);
  const title = getTransactionDisplayTitle(transaction, categoryById);
  const categoryLabel = getTransactionCategoryLabel(transaction, categoryById, {
    includeParent: true,
  });
  const source =
    transaction.source === 'quick_add'
      ? 'AI'
      : transaction.source === 'recurring'
        ? 'Định kỳ'
        : null;

  const rows: { label: string; value: ReactNode }[] = [
    {
      // What has no category says what kind of move it is.
      label: isPlainAmount(transaction.kind) ? 'Loại' : 'Danh mục',
      value: categoryLabel,
    },
    { label: 'Ví', value: getTransactionWalletLabel(transaction, walletById) },
    {
      label: 'Thời gian',
      value: formatDateTimeInZone(transaction.occurredAt, timezone),
    },
  ];
  if (transaction.split) {
    rows.push({
      label: 'Chia tiền',
      value: (
        <span className="inline-flex items-baseline gap-1">
          <span>{transaction.split.peopleCount} người · tổng</span>
          <AmountText
            amount={transaction.split.totalAmount}
            className="text-body leading-5 font-semibold"
          />
        </span>
      ),
    });
  }
  if (transaction.note) {
    rows.push({ label: 'Ghi chú', value: transaction.note });
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2 pt-2 pb-4 text-center">
        <span
          className={cn(
            'flex size-14 items-center justify-center rounded-icon',
            tint.bg,
            tint.fg,
          )}
        >
          <Icon aria-hidden="true" className="size-[17px]" strokeWidth={2} />
        </span>
        <span className="text-card-title break-words text-text">{title}</span>
        <AmountText
          amount={transaction.amount}
          kind={amountKindOf(transaction.kind)}
          size={30}
          className={cn(
            'leading-11',
            isPlainAmount(transaction.kind) && 'text-text',
          )}
        />
        <span className="flex gap-1.5">
          {source ? (
            <span className={cn(BADGE, 'bg-primary-soft text-primary')}>
              {source}
            </span>
          ) : null}
          <span className={cn(BADGE, 'bg-surface-2 text-text-2')}>
            {KIND_LABELS[transaction.kind]}
          </span>
        </span>
      </div>

      <dl className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2 first:border-t-0"
          >
            <dt className="shrink-0 text-small text-text-muted">{row.label}</dt>
            <dd className="min-w-0 text-right text-body font-semibold break-words text-text">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export interface TransactionDetailProps {
  transaction: Transaction;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
  onClose: () => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
  onDuplicate?: (transaction: Transaction) => void;
  /** Left out for whoever may not make a rule from this transaction. */
  onMakeRule?: (transaction: Transaction) => void;
  isDeleting?: boolean;
  isEditingPending?: boolean;
  isUndoing?: boolean;
}

/** What the ⋯ of the detail offers beside its own buttons. */
function extraActions(
  transaction: Transaction,
  {
    onDuplicate,
    onMakeRule,
  }: Pick<TransactionDetailProps, 'onDuplicate' | 'onMakeRule'>,
) {
  // An adjustment is only ever deleted (ADR-067).
  if (isAdjustment(transaction.kind)) return {};
  return {
    onDuplicate: onDuplicate && (() => onDuplicate(transaction)),
    onMakeRule: onMakeRule && (() => onMakeRule(transaction)),
  };
}

/** The card beside the table from 1024px. */
export function DesktopTransactionDetailPanel({
  transaction,
  categoryById,
  walletById,
  timezone,
  onClose,
  onEdit,
  onDelete,
  onDuplicate,
  onMakeRule,
  isDeleting = false,
  isEditingPending = false,
  isUndoing = false,
}: TransactionDetailProps) {
  const rowLocked = isEditingPending || isDeleting || isUndoing;
  const editable = !isAdjustment(transaction.kind);
  return (
    <Card
      role="region"
      aria-label="Chi tiết giao dịch"
      className="flex min-w-0 flex-col"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-card-title text-text">Chi tiết giao dịch</h2>
        <div className="flex gap-2">
          <DetailMenu
            disabled={rowLocked}
            {...extraActions(transaction, { onDuplicate, onMakeRule })}
          />
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label="Đóng chi tiết"
            onClick={onClose}
          >
            <X aria-hidden="true" strokeWidth={2} />
          </Button>
        </div>
      </div>

      <TransactionDetailBody
        transaction={transaction}
        categoryById={categoryById}
        walletById={walletById}
        timezone={timezone}
      />

      <div className="mt-4 flex gap-2">
        {editable ? (
          <Button
            variant="secondary"
            disabled={rowLocked}
            onClick={() => onEdit?.(transaction)}
            className="flex-1"
          >
            <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
            Sửa
          </Button>
        ) : null}
        <Button
          variant="danger"
          aria-label="Xóa giao dịch"
          disabled={rowLocked}
          loading={isDeleting}
          onClick={() => onDelete?.(transaction)}
          className={editable ? undefined : 'flex-1'}
        >
          {isDeleting ? null : (
            <Trash2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
          )}
          Xóa
        </Button>
      </div>
    </Card>
  );
}

/** The whole screen below 1024px. */
export function MobileTransactionDetailDialog({
  open,
  transaction,
  categoryById,
  walletById,
  timezone,
  onClose,
  onEdit,
  onDelete,
  onDuplicate,
  onMakeRule,
  isDeleting = false,
  isEditingPending = false,
  isUndoing = false,
}: TransactionDetailProps & { open: boolean }) {
  const rowLocked = isEditingPending || isDeleting || isUndoing;
  const editable = !isAdjustment(transaction.kind);
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="inset-0 m-0 flex h-dvh max-h-dvh w-full max-w-none flex-col items-stretch gap-0 rounded-none border-0 bg-bg p-0 shadow-none dark:bg-bg lg:hidden">
        <DialogTitle className="sr-only">Chi tiết giao dịch</DialogTitle>
        <DialogDescription className="sr-only">
          Xem và chỉnh sửa thông tin giao dịch
        </DialogDescription>

        <header className="flex items-center gap-2.5 px-4 pt-4 pb-2">
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label="Quay lại"
            onClick={onClose}
            className="[&_svg]:size-[17px]"
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2} />
          </Button>
          <span className="flex-1 text-[17px] leading-6 font-bold">
            Chi tiết giao dịch
          </span>
          {editable ? (
            <Button
              variant="secondary"
              size="icon-lg"
              aria-label="Sửa giao dịch"
              disabled={rowLocked}
              onClick={() => onEdit?.(transaction)}
              className="[&_svg]:size-[17px]"
            >
              <Pencil aria-hidden="true" strokeWidth={2} />
            </Button>
          ) : null}
          <DetailMenu
            large
            disabled={rowLocked}
            {...extraActions(transaction, { onDuplicate, onMakeRule })}
          />
        </header>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-8">
          <Card padding="none" className="px-4 py-2">
            <TransactionDetailBody
              transaction={transaction}
              categoryById={categoryById}
              walletById={walletById}
              timezone={timezone}
            />
          </Card>

          <div className="flex gap-2">
            {editable ? (
              <Button
                variant="secondary"
                size="lg"
                disabled={rowLocked}
                onClick={() => onEdit?.(transaction)}
                className="flex-1"
              >
                <Pencil
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.2}
                />
                Sửa
              </Button>
            ) : null}
            <Button
              variant="danger"
              size="lg"
              disabled={rowLocked}
              loading={isDeleting}
              onClick={() => onDelete?.(transaction)}
              className="flex-1"
            >
              {isDeleting ? null : (
                <Trash2
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.2}
                />
              )}
              Xóa giao dịch
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
