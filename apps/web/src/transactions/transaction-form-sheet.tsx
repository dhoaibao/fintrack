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
  Button,
  Input,
  MoneyInput,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  cn,
} from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  getTodayIsoDate,
  localDateTimeToIsoOffset,
  toFormDateTimeParts,
} from '../lib/date.js';
import {
  isRowBusy,
  isRowDeleted,
  isRowSnapshotSuperseded,
  useCreateTransactionMutation,
  useReplaceTransactionMutation,
  useRowDraftStatus,
} from '../lib/workspace.js';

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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(460px,100%)]">
        <SheetHeader>
          <SheetTitle>
            {isEditing ? 'Sửa giao dịch' : 'Thêm giao dịch'}
          </SheetTitle>
        </SheetHeader>
        <SheetDescription className="sr-only">
          Nhập số tiền, loại, ví và thời gian giao dịch
        </SheetDescription>

        {open ? (
          isPreparing ? (
            <div
              aria-label="Đang chuẩn bị biểu mẫu"
              className="flex flex-col gap-3 py-2"
            >
              <Skeleton className="h-11 w-full rounded-full" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-md" />
            </div>
          ) : prepareError || !workspaceId ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <p className="text-legacy-body font-semibold text-ink-900">
                {prepareError ?? 'Không thể mở biểu mẫu giao dịch.'}
              </p>
              <div className="flex w-full gap-2.5 pt-1">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onOpenChange(false)}
                  className="flex-1 font-bold"
                >
                  Đóng
                </Button>
                {onRetryPrepare ? (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onRetryPrepare}
                    className="flex-1 font-bold"
                  >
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
              <p className="text-legacy-body font-semibold text-ink-900">
                Giao dịch này đang lưu thay đổi trước đó.
              </p>
              <p className="text-body-sm text-ink-500">
                Vui lòng đợi cập nhật hoàn tất rồi mở lại để sửa.
              </p>
              <Button
                variant="secondary"
                size="md"
                onClick={closeCurrentOpening}
                className="mt-1 w-full font-bold"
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
      </SheetContent>
    </Sheet>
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
  const categorySelectId = useId();
  const walletSelectId = useId();
  const toWalletSelectId = useId();
  const dateInputId = useId();
  const timeInputId = useId();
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
        nextErrors.amount = 'Không đọc được số tiền. Thử “35k”.';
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

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={isPending} className="contents">
        <div
          role="radiogroup"
          aria-label="Loại giao dịch"
          className="grid grid-cols-3 gap-1 rounded-full bg-ink-100 p-1"
        >
          {(['expense', 'income', 'transfer'] as const).map((option) => {
            const selected = kind === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleKindChange(option)}
                className={cn(
                  'h-11 cursor-pointer rounded-full text-body-sm font-semibold transition-colors outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-60 lg:h-10',
                  selected
                    ? 'bg-ink-900 text-card'
                    : 'text-ink-600 hover:text-ink-900',
                )}
              >
                {KIND_LABELS[option]}
              </button>
            );
          })}
        </div>

        <MoneyInput
          label="Số tiền"
          kind={kind}
          value={amount}
          disabled={isPending}
          error={fieldErrors.amount}
          onValueChange={(next, detail) => {
            setAmount(next);
            setAmountStatus(detail.status);
            if (fieldErrors.amount) {
              setFieldErrors((prev) => ({ ...prev, amount: undefined }));
            }
          }}
        />

        {existingSplit ? (
          convertingSplitKind ? (
            <div className="flex flex-col gap-2 rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
              <span>
                Giao dịch này đang chia {existingSplit.peopleCount} người. Đổi
                sang {KIND_LABELS[kind]} sẽ xóa thông tin chia tiền.
              </span>
              <label
                htmlFor={confirmDropSplitId}
                className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-ink-900"
              >
                <input
                  id={confirmDropSplitId}
                  type="checkbox"
                  checked={confirmDropSplit}
                  onChange={(event) => {
                    setConfirmDropSplit(event.target.checked);
                    if (event.target.checked) setFormError(null);
                  }}
                  className="size-4 accent-brand-600"
                />
                <span>Xác nhận bỏ thông tin chia tiền</span>
              </label>
            </div>
          ) : (
            <p className="flex flex-wrap items-center gap-1 rounded-md bg-ink-100 px-3.5 py-2.5 text-small font-medium text-ink-700">
              <span>
                Đang giữ thông tin chia {existingSplit.peopleCount} người · tổng
              </span>
              <AmountText
                amount={existingSplit.totalAmount}
                currencyTone="muted-on-tint"
                size={15}
                className="text-small font-semibold"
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
            if (fieldErrors.title) {
              setFieldErrors((prev) => ({ ...prev, title: undefined }));
            }
          }}
        />

        {kind !== 'transfer' ? (
          <div className="flex flex-col gap-2">
            <label
              htmlFor={categorySelectId}
              className="text-small font-semibold"
            >
              Danh mục
            </label>
            <select
              id={categorySelectId}
              value={categoryId}
              disabled={isPending}
              aria-invalid={Boolean(fieldErrors.categoryId) || undefined}
              onChange={(event) => {
                setCategoryId(event.target.value);
                if (fieldErrors.categoryId) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    categoryId: undefined,
                  }));
                }
              }}
              className={cn(
                'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring',
                fieldErrors.categoryId && 'border-danger-solid',
              )}
            >
              <option value="">Chọn danh mục</option>
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {fieldErrors.categoryId ? (
              <p role="alert" className="text-small font-medium text-danger-fg">
                {fieldErrors.categoryId}
              </p>
            ) : null}
          </div>
        ) : null}

        <div
          className={cn(
            'grid gap-3',
            kind === 'transfer' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1',
          )}
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor={walletSelectId}
              className="text-small font-semibold"
            >
              {kind === 'transfer' ? 'Từ ví' : 'Ví'}
            </label>
            <select
              id={walletSelectId}
              value={walletId}
              disabled={isPending}
              aria-invalid={Boolean(fieldErrors.walletId) || undefined}
              onChange={(event) => {
                setWalletId(event.target.value);
                if (fieldErrors.walletId) {
                  setFieldErrors((prev) => ({ ...prev, walletId: undefined }));
                }
              }}
              className={cn(
                'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring',
                fieldErrors.walletId && 'border-danger-solid',
              )}
            >
              <option value="">Chọn ví</option>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </select>
            {fieldErrors.walletId ? (
              <p role="alert" className="text-small font-medium text-danger-fg">
                {fieldErrors.walletId}
              </p>
            ) : null}
          </div>

          {kind === 'transfer' ? (
            <div className="flex flex-col gap-2">
              <label
                htmlFor={toWalletSelectId}
                className="text-small font-semibold"
              >
                Đến ví
              </label>
              <select
                id={toWalletSelectId}
                value={toWalletId}
                disabled={isPending}
                aria-invalid={Boolean(fieldErrors.toWalletId) || undefined}
                onChange={(event) => {
                  setToWalletId(event.target.value);
                  if (fieldErrors.toWalletId) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      toWalletId: undefined,
                    }));
                  }
                }}
                className={cn(
                  'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring',
                  fieldErrors.toWalletId && 'border-danger-solid',
                )}
              >
                <option value="">Chọn ví đích</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
              {fieldErrors.toWalletId ? (
                <p
                  role="alert"
                  className="text-small font-medium text-danger-fg"
                >
                  {fieldErrors.toWalletId}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {kind === 'transfer' && wallets.length < 2 ? (
          <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
            Bạn mới có 1 ví nên chưa thể chuyển sang ví khác.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={dateInputId} className="text-small font-semibold">
              Ngày
            </label>
            <input
              id={dateInputId}
              type="date"
              value={dateStr}
              disabled={isPending}
              onChange={(event) => {
                setDateStr(event.target.value);
                if (fieldErrors.occurredAt) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    occurredAt: undefined,
                  }));
                }
              }}
              className="h-12 w-full rounded-md border-2 border-input bg-card px-3.5 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={timeInputId} className="text-small font-semibold">
              Giờ
            </label>
            <input
              id={timeInputId}
              type="time"
              value={timeStr}
              disabled={isPending}
              onChange={(event) => {
                setTimeStr(event.target.value);
                if (fieldErrors.occurredAt) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    occurredAt: undefined,
                  }));
                }
              }}
              className="h-12 w-full rounded-md border-2 border-input bg-card px-3.5 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
            />
          </div>
        </div>
        {fieldErrors.occurredAt ? (
          <p
            role="alert"
            className="-mt-2 text-small font-medium text-danger-fg"
          >
            {fieldErrors.occurredAt}
          </p>
        ) : null}

        <Input
          label="Ghi chú"
          placeholder="Ví dụ: Cà phê sáng với đồng nghiệp"
          value={note}
          maxLength={500}
          disabled={isPending}
          error={fieldErrors.note}
          onChange={(event) => {
            setNote(event.target.value);
            if (fieldErrors.note) {
              setFieldErrors((prev) => ({ ...prev, note: undefined }));
            }
          }}
        />

        {draftBlockedMessage || formError ? (
          <p
            role="alert"
            className="rounded-md bg-danger-bg px-3.5 py-2.5 text-small font-medium text-danger-fg"
          >
            {draftBlockedMessage ?? formError}
          </p>
        ) : null}
      </fieldset>

      <div className="flex gap-2.5 pt-1">
        <Button
          variant="secondary"
          size="md"
          onClick={onClose}
          className="flex-1 font-bold"
        >
          Hủy
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={isPending}
          className="flex-1 font-bold"
        >
          {isEditing ? 'Lưu thay đổi' : 'Lưu giao dịch'}
        </Button>
      </div>
    </form>
  );
}
