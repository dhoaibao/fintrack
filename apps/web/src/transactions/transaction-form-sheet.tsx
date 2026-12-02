import {
  createTransactionInputSchema,
  type Category,
  type CreateTransactionInput,
  type Transaction,
  type TransactionKind,
  type Wallet,
} from '@fintrack/shared';
import {
  AmountText,
  BottomSheet,
  Button,
  DatePicker,
  Dialog,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  MoneyInput,
  RedesignScope,
  SegmentedControl,
  Select,
  Skeleton,
  TimePicker,
  UNREADABLE_AMOUNT,
  cn,
  type SelectOption,
} from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import {
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  getTodayIsoDate,
  localDateTimeToIsoOffset,
  toFormDateTimeParts,
} from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  isRowBusy,
  isRowDeleted,
  isRowSnapshotSuperseded,
  useCreateTransactionMutation,
  useReplaceTransactionMutation,
  useRowDraftStatus,
} from '../lib/workspace.js';
import { walletLook } from '../overview/visuals.js';
import { getCategoryIcon, getCategoryTint } from './category-visuals.js';

type FieldErrors = Partial<
  Record<
    | 'amount'
    | 'title'
    | 'categoryId'
    | 'walletId'
    | 'toWalletId'
    | 'occurredAt'
    | 'note',
    string
  >
>;

const KIND_LABELS: Record<TransactionKind, string> = {
  expense: 'Chi',
  income: 'Thu',
  transfer: 'Chuyển ví',
};

function mapFieldIssueMessage(field: keyof FieldErrors): string {
  switch (field) {
    case 'amount':
      return 'Nhập số tiền lớn hơn 0.';
    case 'title':
      return 'Tên giao dịch từ 1 đến 100 ký tự.';
    case 'categoryId':
      return 'Chọn danh mục phù hợp.';
    case 'walletId':
      return 'Chọn ví nguồn hợp lệ.';
    case 'toWalletId':
      return 'Ví đích phải khác ví nguồn.';
    case 'occurredAt':
      return 'Nhập ngày và giờ hợp lệ.';
    case 'note':
      return 'Ghi chú tối đa 500 ký tự.';
  }
}

function getCurrentTimeHHmm(timeZone: string): string {
  return toFormDateTimeParts(new Date().toISOString(), timeZone).time;
}

export function categoryOption(category: Category): SelectOption {
  const Icon = getCategoryIcon(category.icon);
  const tint = getCategoryTint(category.colorToken);
  return {
    value: category.id,
    label: category.name,
    leading: (
      <span
        aria-hidden="true"
        className={cn(
          'flex size-6 flex-none items-center justify-center rounded-segment',
          tint.bg,
          tint.fg,
        )}
      >
        <Icon className="size-3.5" strokeWidth={2} />
      </span>
    ),
  };
}

export function walletOption(wallet: Wallet): SelectOption {
  return {
    value: wallet.id,
    label: wallet.name,
    leading: (
      <span
        aria-hidden="true"
        className={cn(
          'size-2 flex-none rounded-[3px]',
          walletLook(wallet.type).fill,
        )}
      />
    ),
    trailing: (
      <AmountText
        amount={wallet.balance}
        className="text-small leading-[19px] font-semibold"
      />
    ),
  };
}

/** The actions of a form: at the end of a dialog, across a bottom sheet. */
export const FORM_ACTIONS =
  'max-md:mt-0 max-md:gap-2.5 max-md:border-t-0 max-md:pt-1 max-md:*:h-11 max-md:*:flex-1 max-md:*:text-body';

const NOTICE = 'rounded-control px-3.5 py-2.5 text-small font-medium';

/**
 * A 520px dialog, or a bottom sheet on a phone. Which of the two is settled as
 * it opens: turning a device must not throw away what was typed.
 */
export function FormOverlay({
  open,
  onOpenChange,
  title,
  hint,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Shown under the title of the dialog. */
  hint: string | null;
  /** Without a hint, what a screen reader alone hears of the dialog. */
  description: string;
  children: ReactNode;
}) {
  const narrow = useMediaQuery(PHONE_QUERY);
  const [phone, setPhone] = useState(narrow);
  if (!open && phone !== narrow) setPhone(narrow);

  if (phone) {
    return (
      <BottomSheet title={title} open={open} onOpenChange={onOpenChange}>
        {children}
      </BottomSheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(520px,calc(100%-3rem))]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription
              className={
                hint
                  ? 'mt-0 text-small leading-[19px] text-text-muted'
                  : 'sr-only'
              }
            >
              {hint ?? description}
            </DialogDescription>
          </div>
          <DialogCloseButton />
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export interface TransactionFormSheetProps {
  open: boolean;
  openingId?: number;
  onOpenChange: (open: boolean) => void;
  onCloseOpening?: (openingId: number) => void;
  workspaceId: string | null;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  initialKind?: TransactionKind;
  editingTransaction?: Transaction | null;
  editBusy?: boolean;
  isPreparing?: boolean;
  prepareError?: string | null;
  onRetryPrepare?: () => void;
  onSuccess?: (message: string) => void;
}

export function TransactionFormSheet({
  open,
  openingId = 0,
  onOpenChange,
  onCloseOpening,
  workspaceId,
  timezone,
  wallets,
  categories,
  initialKind = 'expense',
  editingTransaction = null,
  editBusy = false,
  isPreparing = false,
  prepareError = null,
  onRetryPrepare,
  onSuccess,
}: TransactionFormSheetProps) {
  const isEditing = Boolean(editingTransaction);
  const bodyKey = editingTransaction
    ? `${openingId}:edit:${editingTransaction.id}`
    : `${openingId}:new:${initialKind}`;

  const closeCurrentOpening = () => {
    if (onCloseOpening) {
      onCloseOpening(openingId);
    } else {
      onOpenChange(false);
    }
  };

  return (
    <RedesignScope>
      <FormOverlay
        open={open}
        onOpenChange={onOpenChange}
        title={isEditing ? 'Sửa giao dịch' : 'Thêm giao dịch'}
        hint={isEditing ? null : 'Hoặc dùng Nhập AI để gõ như nhắn tin'}
        description="Nhập số tiền, loại, ví và thời gian giao dịch"
      >
        {open ? (
          isPreparing ? (
            <div
              aria-label="Đang chuẩn bị biểu mẫu"
              role="status"
              className="flex flex-col gap-3 py-1"
            >
              <Skeleton className="h-9.5 w-full rounded-control" />
              <Skeleton className="h-32 w-full rounded-notice" />
              <Skeleton className="h-10 w-full rounded-control" />
            </div>
          ) : prepareError || !workspaceId ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <p className="text-body font-semibold text-text">
                {prepareError ?? 'Không thể mở biểu mẫu giao dịch.'}
              </p>
              <div className="flex w-full gap-2.5 pt-1 *:flex-1 max-md:*:h-11">
                <Button variant="secondary" onClick={() => onOpenChange(false)}>
                  Đóng
                </Button>
                {onRetryPrepare ? (
                  <Button onClick={onRetryPrepare}>
                    <RotateCcw
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2.2}
                    />
                    Thử lại
                  </Button>
                ) : null}
              </div>
            </div>
          ) : editBusy ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <p className="text-body font-semibold text-text">
                Giao dịch này đang lưu thay đổi trước đó.
              </p>
              <p className="text-small text-text-muted">
                Vui lòng đợi cập nhật hoàn tất rồi mở lại để sửa.
              </p>
              <Button
                variant="secondary"
                onClick={closeCurrentOpening}
                className="mt-1 w-full max-md:h-11"
              >
                Đóng
              </Button>
            </div>
          ) : (
            <TransactionFormBody
              key={bodyKey}
              onClose={closeCurrentOpening}
              workspaceId={workspaceId}
              timezone={timezone}
              wallets={wallets}
              categories={categories}
              initialKind={initialKind}
              editingTransaction={editingTransaction}
              onSuccess={onSuccess}
            />
          )
        ) : null}
      </FormOverlay>
    </RedesignScope>
  );
}

function TransactionFormBody({
  onClose,
  workspaceId,
  timezone,
  wallets,
  categories,
  initialKind,
  editingTransaction,
  onSuccess,
}: {
  onClose: () => void;
  workspaceId: string;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  initialKind: TransactionKind;
  editingTransaction: Transaction | null;
  onSuccess?: (message: string) => void;
}) {
  const isEditing = Boolean(editingTransaction);
  const confirmDropSplitId = useId();

  const queryClient = useQueryClient();
  const createMutation = useCreateTransactionMutation(workspaceId);
  const replaceMutation = useReplaceTransactionMutation(workspaceId, timezone);
  const draftStatus = useRowDraftStatus(
    workspaceId,
    editingTransaction,
    replaceMutation.isPending || replaceMutation.isSuccess,
  );

  const defaultWallet = wallets[0]?.id ?? '';
  const secondWallet = wallets.find((w) => w.id !== defaultWallet)?.id ?? '';
  const defaultCategory =
    categories.find((c) => c.kind === initialKind)?.id ?? '';
  const editParts = editingTransaction
    ? toFormDateTimeParts(editingTransaction.occurredAt, timezone)
    : null;

  const [kind, setKind] = useState<TransactionKind>(
    editingTransaction?.kind ?? initialKind,
  );
  const [amount, setAmount] = useState<bigint | null>(
    editingTransaction?.amount ?? null,
  );
  const [amountStatus, setAmountStatus] = useState<
    'empty' | 'valid' | 'invalid'
  >(editingTransaction ? 'valid' : 'empty');
  const [title, setTitle] = useState(editingTransaction?.title ?? '');
  const [categoryId, setCategoryId] = useState(
    editingTransaction?.categoryId ?? defaultCategory,
  );
  const [walletId, setWalletId] = useState(
    editingTransaction?.walletId ?? defaultWallet,
  );
  const [toWalletId, setToWalletId] = useState(
    editingTransaction?.toWalletId ?? secondWallet,
  );
  const [dateStr, setDateStr] = useState(
    editParts?.date ?? getTodayIsoDate(timezone),
  );
  const [timeStr, setTimeStr] = useState(
    editParts?.time ?? getCurrentTimeHHmm(timezone),
  );
  const [note, setNote] = useState(editingTransaction?.note ?? '');
  const [confirmDropSplit, setConfirmDropSplit] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const existingSplit = editingTransaction?.split ?? null;
  const convertingSplitKind = Boolean(existingSplit && kind !== 'expense');

  const filteredCategories = useMemo(
    () =>
      kind === 'transfer'
        ? []
        : categories.filter((category) => category.kind === kind),
    [categories, kind],
  );

  function clearError(field: keyof FieldErrors) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleKindChange(nextKind: TransactionKind) {
    setKind(nextKind);
    setConfirmDropSplit(false);
    setFieldErrors({});
    setFormError(null);
    if (nextKind === 'transfer') {
      if (!toWalletId || toWalletId === walletId) {
        const other = wallets.find((w) => w.id !== walletId)?.id ?? '';
        setToWalletId(other);
      }
    } else {
      const matching = categories.filter((c) => c.kind === nextKind);
      if (!matching.some((c) => c.id === categoryId)) {
        setCategoryId(matching[0]?.id ?? '');
      }
    }
  }

  const isPending = createMutation.isPending || replaceMutation.isPending;
  const draftBlockedMessage = editingTransaction
    ? draftStatus.isDeleted
      ? 'Giao dịch này đã bị xóa.'
      : draftStatus.isExternalBusy
        ? 'Giao dịch đang được cập nhật hoặc xóa, vui lòng đợi.'
        : draftStatus.isSuperseded
          ? 'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.'
          : null
    : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (editingTransaction) {
      if (isRowDeleted(queryClient, workspaceId, editingTransaction.id)) {
        setFormError('Giao dịch này đã bị xóa.');
        return;
      }
      if (isRowBusy(queryClient, workspaceId, editingTransaction.id)) {
        setFormError('Giao dịch đang được cập nhật hoặc xóa, vui lòng đợi.');
        return;
      }
      if (
        isRowSnapshotSuperseded(queryClient, workspaceId, editingTransaction)
      ) {
        setFormError(
          'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.',
        );
        return;
      }
    }

    const nextErrors: FieldErrors = {};
    if (amount === null || amount <= 0n) {
      if (amountStatus !== 'invalid') {
        nextErrors.amount = 'Nhập số tiền lớn hơn 0.';
      } else {
        nextErrors.amount = UNREADABLE_AMOUNT;
      }
    } else if (
      kind === 'expense' &&
      existingSplit &&
      amount > existingSplit.totalAmount
    ) {
      nextErrors.amount =
        'Số tiền phần bạn không được vượt quá tổng chia tiền.';
    }

    if (!dateStr || !timeStr) {
      nextErrors.occurredAt = 'Chọn ngày và giờ giao dịch.';
    }

    if (kind !== 'transfer' && !categoryId) {
      nextErrors.categoryId = 'Chọn danh mục phù hợp.';
    }
    if (!walletId) {
      nextErrors.walletId = 'Chọn ví.';
    }
    if (kind === 'transfer') {
      if (!toWalletId) {
        nextErrors.toWalletId = 'Chọn ví đích.';
      } else if (toWalletId === walletId) {
        nextErrors.toWalletId = 'Ví đích phải khác ví nguồn.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (convertingSplitKind && !confirmDropSplit) {
      setFormError(
        'Vui lòng xác nhận bỏ thông tin chia tiền khi đổi loại giao dịch.',
      );
      return;
    }

    const dateTimeChanged =
      !editParts || dateStr !== editParts.date || timeStr !== editParts.time;
    const occurredAt = dateTimeChanged
      ? localDateTimeToIsoOffset(dateStr, timeStr, timezone)
      : editingTransaction!.occurredAt;

    if (!occurredAt) {
      setFieldErrors({
        occurredAt:
          'Giờ này không tồn tại do chuyển đổi múi giờ. Vui lòng chọn giờ khác.',
      });
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedNote = note.trim();

    const basePayload = {
      amount: amount!.toString(),
      walletId,
      occurredAt,
      ...(trimmedTitle.length > 0 ? { title: trimmedTitle } : {}),
      ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
    };

    const rawCandidate: unknown =
      kind === 'transfer'
        ? {
            kind: 'transfer',
            ...basePayload,
            toWalletId,
          }
        : kind === 'income'
          ? {
              kind: 'income',
              ...basePayload,
              categoryId,
            }
          : {
              kind: 'expense',
              ...basePayload,
              categoryId,
              ...(existingSplit
                ? {
                    split: {
                      totalAmount: existingSplit.totalAmount.toString(),
                      peopleCount: existingSplit.peopleCount,
                    },
                  }
                : {}),
            };

    const parsed = createTransactionInputSchema.safeParse(rawCandidate);
    if (!parsed.success) {
      const schemaErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          typeof key === 'string' &&
          (key === 'amount' ||
            key === 'title' ||
            key === 'categoryId' ||
            key === 'walletId' ||
            key === 'toWalletId' ||
            key === 'occurredAt' ||
            key === 'note') &&
          !schemaErrors[key]
        ) {
          schemaErrors[key] = mapFieldIssueMessage(key);
        }
      }
      setFieldErrors(schemaErrors);
      if (Object.keys(schemaErrors).length === 0) {
        setFormError('Vui lòng kiểm tra lại thông tin giao dịch.');
      }
      return;
    }

    setFieldErrors({});

    try {
      const validInput: CreateTransactionInput = parsed.data;
      if (editingTransaction) {
        const result = await replaceMutation.mutateAsync({
          transactionId: editingTransaction.id,
          input: validInput,
          expectedSnapshot: editingTransaction,
        });
        onClose();
        onSuccess?.(
          result.superseded
            ? 'Giao dịch đã thay đổi từ nguồn khác, đang cập nhật lại'
            : 'Đã cập nhật giao dịch',
        );
      } else {
        await createMutation.mutateAsync(validInput);
        onClose();
        onSuccess?.('Đã thêm giao dịch');
      }
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.code === 'VALIDATION_FAILED' && error.details.length > 0) {
          const apiFieldErrors: FieldErrors = {};
          for (const detail of error.details) {
            const key = detail.path[0];
            if (
              typeof key === 'string' &&
              (key === 'amount' ||
                key === 'title' ||
                key === 'categoryId' ||
                key === 'walletId' ||
                key === 'toWalletId' ||
                key === 'occurredAt' ||
                key === 'note') &&
              !apiFieldErrors[key]
            ) {
              apiFieldErrors[key] = mapFieldIssueMessage(key);
            }
          }
          if (Object.keys(apiFieldErrors).length > 0) {
            setFieldErrors(apiFieldErrors);
            return;
          }
        }
        setFormError(error.userMessage);
        return;
      }
      setFormError('Không thể lưu giao dịch lúc này. Vui lòng thử lại.');
    }
  }

  const walletOptions = wallets.map(walletOption);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={isPending} className="contents">
        <SegmentedControl
          label="Loại giao dịch"
          size="md"
          stretch
          value={kind}
          options={(['expense', 'income', 'transfer'] as const).map(
            (option) => ({
              value: option,
              label: KIND_LABELS[option],
              disabled: isPending,
            }),
          )}
          onValueChange={(next) => handleKindChange(next as TransactionKind)}
        />

        <MoneyInput
          // The board edges the panel, which the sheet in Dark needs.
          className="border border-border"
          label="Số tiền"
          kind={kind}
          value={amount}
          disabled={isPending}
          error={fieldErrors.amount}
          onValueChange={(next, detail) => {
            setAmount(next);
            setAmountStatus(detail.status);
            clearError('amount');
          }}
        />

        {existingSplit ? (
          convertingSplitKind ? (
            <div
              className={cn(
                NOTICE,
                'flex flex-col gap-2 bg-warning-soft text-warning',
              )}
            >
              <span>
                Giao dịch này đang chia {existingSplit.peopleCount} người. Đổi
                sang {KIND_LABELS[kind]} sẽ xóa thông tin chia tiền.
              </span>
              <label
                htmlFor={confirmDropSplitId}
                className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-text"
              >
                <input
                  id={confirmDropSplitId}
                  type="checkbox"
                  checked={confirmDropSplit}
                  onChange={(event) => {
                    setConfirmDropSplit(event.target.checked);
                    if (event.target.checked) setFormError(null);
                  }}
                  className="size-4 accent-primary"
                />
                <span>Xác nhận bỏ thông tin chia tiền</span>
              </label>
            </div>
          ) : (
            <p
              className={cn(
                NOTICE,
                'flex flex-wrap items-baseline gap-1 bg-surface-2 text-text-2 dark:bg-surface-3',
              )}
            >
              <span>
                Đang giữ thông tin chia {existingSplit.peopleCount} người · tổng
              </span>
              <AmountText
                amount={existingSplit.totalAmount}
                className="text-small leading-[19px] font-semibold"
              />
            </p>
          )
        ) : null}

        <Input
          label="Tên giao dịch"
          placeholder="Ví dụ: Highlands Coffee"
          value={title}
          maxLength={100}
          disabled={isPending}
          error={fieldErrors.title}
          onChange={(event) => {
            setTitle(event.target.value);
            clearError('title');
          }}
        />

        <div className="grid grid-cols-2 items-start gap-3">
          {kind !== 'transfer' ? (
            <Select
              key={kind}
              label="Danh mục"
              placeholder="Chọn danh mục"
              options={filteredCategories.map(categoryOption)}
              value={categoryId || null}
              disabled={isPending}
              error={fieldErrors.categoryId}
              onValueChange={(next) => {
                setCategoryId(next);
                clearError('categoryId');
              }}
            />
          ) : null}
          <Select
            label={kind === 'transfer' ? 'Từ ví' : 'Ví'}
            placeholder="Chọn ví"
            options={walletOptions}
            value={walletId || null}
            disabled={isPending}
            error={fieldErrors.walletId}
            onValueChange={(next) => {
              setWalletId(next);
              clearError('walletId');
            }}
          />
          {kind === 'transfer' ? (
            <Select
              label="Đến ví"
              placeholder="Chọn ví đích"
              options={walletOptions}
              value={toWalletId || null}
              disabled={isPending}
              error={fieldErrors.toWalletId}
              onValueChange={(next) => {
                setToWalletId(next);
                clearError('toWalletId');
              }}
            />
          ) : null}
        </div>

        {kind === 'transfer' && wallets.length < 2 ? (
          <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
            Bạn mới có 1 ví nên chưa thể chuyển sang ví khác.
          </p>
        ) : null}

        <div className="grid grid-cols-2 items-start gap-3">
          <DatePicker
            label="Ngày"
            today={getTodayIsoDate(timezone)}
            value={dateStr || null}
            disabled={isPending}
            onValueChange={(next) => {
              setDateStr(next);
              clearError('occurredAt');
            }}
          />
          <TimePicker
            label="Giờ"
            now={getCurrentTimeHHmm(timezone)}
            value={timeStr || null}
            disabled={isPending}
            onValueChange={(next) => {
              setTimeStr(next);
              clearError('occurredAt');
            }}
          />
        </div>
        {fieldErrors.occurredAt ? (
          <p role="alert" className="-mt-2 text-small font-medium text-danger">
            {fieldErrors.occurredAt}
          </p>
        ) : null}

        <Input
          label="Ghi chú"
          placeholder="Không bắt buộc"
          value={note}
          maxLength={500}
          disabled={isPending}
          error={fieldErrors.note}
          onChange={(event) => {
            setNote(event.target.value);
            clearError('note');
          }}
        />

        {draftBlockedMessage || formError ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {draftBlockedMessage ?? formError}
          </p>
        ) : null}
      </fieldset>

      <DialogActions divided className={FORM_ACTIONS}>
        <Button variant="secondary" onClick={onClose}>
          Hủy
        </Button>
        <Button type="submit" loading={isPending}>
          {isEditing ? 'Lưu thay đổi' : 'Lưu giao dịch'}
        </Button>
      </DialogActions>
    </form>
  );
}
