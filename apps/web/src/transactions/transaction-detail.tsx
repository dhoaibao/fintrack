import type { Category, Transaction, Wallet } from '@fintrack/shared';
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
import {
  Calendar,
  ChevronLeft,
  Pencil,
  Split,
  Tag,
  Trash2,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateTimeInZone } from '../lib/date.js';
import {
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
} from './category-visuals.js';

export function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

interface TransactionDetailBodyProps {
  transaction: Transaction;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
  onTint?: boolean;
}

function TransactionDetailBody({
  transaction,
  categoryById,
  walletById,
  timezone,
  onTint = false,
}: TransactionDetailBodyProps) {
  const { Icon, tint } = getTransactionVisual(transaction, categoryById);
  const title = getTransactionDisplayTitle(transaction, categoryById);
  const categoryLabel = getTransactionCategoryLabel(transaction, categoryById, {
    includeParent: true,
  });
  const walletLabel = getTransactionWalletLabel(transaction, walletById);
  const dateTimeLabel = formatDateTimeInZone(transaction.occurredAt, timezone);

  const rows = [
    {
      key: 'category',
      Icon: Tag,
      label: transaction.kind === 'transfer' ? 'Loại' : 'Danh mục',
      value: categoryLabel,
    },
    {
      key: 'wallet',
      Icon: WalletIcon,
      label: 'Ví',
      value: walletLabel,
    },
    {
      key: 'date',
      Icon: Calendar,
      label: 'Ngày',
      value: dateTimeLabel,
    },
    ...(transaction.split
      ? [
          {
            key: 'split',
            Icon: Split,
            label: 'Chia tiền',
            value: (
              <span className="inline-flex items-center gap-1">
                <span>{transaction.split.peopleCount} người · tổng</span>
                <AmountText
                  amount={transaction.split.totalAmount}
                  size={15}
                  className="text-body-sm font-semibold"
                />
              </span>
            ),
          },
        ]
      : []),
    ...(transaction.note
      ? [
          {
            key: 'note',
            Icon: Pencil,
            label: 'Ghi chú',
            value: transaction.note,
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="flex flex-col items-center gap-2 pt-1 pb-2 text-center">
        <span
          className={cn(
            'flex size-16 items-center justify-center rounded-full',
            tint.bg,
            tint.fg,
          )}
        >
          <Icon aria-hidden="true" className="size-7" strokeWidth={2} />
        </span>
        <span className="text-[16px] font-semibold text-ink-900">{title}</span>
        <AmountText
          amount={transaction.amount}
          kind={transaction.kind === 'income' ? 'income' : 'balance'}
          currencyTone={
            transaction.kind === 'income'
              ? 'income'
              : onTint
                ? 'muted-on-tint'
                : 'muted'
          }
          size={40}
        />
      </div>

      <div className="flex flex-col rounded-xl bg-card px-4 lg:rounded-none lg:bg-transparent lg:px-0">
        {rows.map((row, index) => {
          const RowIcon = row.Icon;
          const isLast = index === rows.length - 1;
          return (
            <div
              key={row.key}
              className={cn(
                'flex min-h-[52px] items-center gap-3 py-2',
                !isLast && 'border-b-2 border-ink-100',
              )}
            >
              <RowIcon
                aria-hidden="true"
                className="size-[18px] shrink-0 text-ink-500"
                strokeWidth={2}
              />
              <span className="flex-1 text-body-sm text-ink-500">
                {row.label}
              </span>
              <span className="text-right text-body-sm font-semibold text-ink-900">
                {row.value}
              </span>
            </div>
          );
        })}
      </div>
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
  isDeleting?: boolean;
  isEditingPending?: boolean;
  isUndoing?: boolean;
}

export function DesktopTransactionDetailPanel({
  transaction,
  categoryById,
  walletById,
  timezone,
  onClose,
  onEdit,
  onDelete,
  isDeleting = false,
  isEditingPending = false,
  isUndoing = false,
}: TransactionDetailProps) {
  const rowLocked = isEditingPending || isDeleting || isUndoing;
  return (
    <Card
      role="region"
      aria-label="Chi tiết giao dịch"
      className="hidden self-start p-6 lg:col-span-4 lg:flex lg:flex-col lg:gap-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body-sm font-semibold text-ink-500">
          Chi tiết giao dịch
        </h2>
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Đóng chi tiết"
          onClick={onClose}
          className="bg-ink-100 not-disabled:hover:bg-ink-200 not-disabled:active:bg-ink-300"
        >
          <X aria-hidden="true" className="size-4" strokeWidth={2.4} />
        </Button>
      </div>

      <TransactionDetailBody
        transaction={transaction}
        categoryById={categoryById}
        walletById={walletById}
        timezone={timezone}
      />

      <div className="flex items-center gap-2 pt-1">
        <Button
          variant="dark"
          size="md"
          disabled={rowLocked}
          onClick={() => onEdit?.(transaction)}
          className="h-11 font-bold"
        >
          <Pencil aria-hidden="true" className="size-4" strokeWidth={2.4} />
          Sửa
        </Button>
        <span className="flex-1" />
        <Button
          variant="danger"
          size="icon"
          aria-label="Xóa giao dịch"
          disabled={rowLocked}
          loading={isDeleting}
          onClick={() => onDelete?.(transaction)}
          className="size-11"
        >
          <Trash2 aria-hidden="true" className="size-[18px]" strokeWidth={2} />
        </Button>
      </div>
    </Card>
  );
}

export function MobileTransactionDetailDialog({
  open,
  transaction,
  categoryById,
  walletById,
  timezone,
  onClose,
  onEdit,
  onDelete,
  isDeleting = false,
  isEditingPending = false,
  isUndoing = false,
}: TransactionDetailProps & { open: boolean }) {
  const rowLocked = isEditingPending || isDeleting || isUndoing;
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="fixed inset-0 m-0 flex h-dvh max-h-dvh w-full max-w-none flex-col items-stretch gap-4 rounded-none bg-ink-bg p-0 text-left shadow-none lg:hidden">
        <DialogTitle className="sr-only">Chi tiết giao dịch</DialogTitle>
        <DialogDescription className="sr-only">
          Xem và chỉnh sửa thông tin giao dịch
        </DialogDescription>

        <header className="flex items-center gap-2.5 px-4 pt-4 pb-2">
          <button
            type="button"
            aria-label="Quay lại"
            onClick={onClose}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-ink-900 outline-hidden focus-visible:shadow-button-ring"
          >
            <ChevronLeft
              aria-hidden="true"
              className="size-5"
              strokeWidth={2.4}
            />
          </button>
          <span className="flex-1 text-[17px] font-bold text-ink-900">
            Chi tiết giao dịch
          </span>
          <button
            type="button"
            aria-label="Sửa giao dịch"
            disabled={rowLocked}
            onClick={() => onEdit?.(transaction)}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-ink-900 outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Pencil
              aria-hidden="true"
              className="size-[18px]"
              strokeWidth={2}
            />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-4 pb-8">
          <TransactionDetailBody
            transaction={transaction}
            categoryById={categoryById}
            walletById={walletById}
            timezone={timezone}
            onTint
          />

          <div className="mt-2 flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              disabled={rowLocked}
              onClick={() => onEdit?.(transaction)}
              className="h-[52px] bg-card font-bold text-ink-900 hover:bg-ink-100"
            >
              Sửa
            </Button>
            <Button
              variant="secondary"
              size="lg"
              disabled={rowLocked}
              loading={isDeleting}
              onClick={() => onDelete?.(transaction)}
              className="h-[52px] flex-1 bg-card font-bold text-danger-fg hover:bg-danger-bg"
            >
              Xóa giao dịch
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
