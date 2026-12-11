import {
  createTransactionInputSchema,
  type Category,
  type CreateTransactionInput,
  type EntryKind,
  type Transaction,
  type Wallet,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  DatePicker,
  DialogActions,
  Input,
  MoneyInput,
  SegmentedControl,
  Select,
  Skeleton,
  TimePicker,
  UNREADABLE_AMOUNT,
  cn,
  useCopy,
} from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { pickableWallets } from '../lib/wallets.js';
import { WalletForm } from '../wallets/wallet-form.js';
import { CategoryForm } from './category-form.js';
import { CATEGORY_FORM_COPY, TRANSACTION_FORM_COPY } from './copy.js';
import type { TransactionDraft } from './drafts.js';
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
import {
  FORM_ACTIONS,
  FormOverlay,
  NOTICE,
  categoryOption,
  walletOption,
} from '../shell/form-overlay.js';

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
  initialKind?: EntryKind;
  editingTransaction?: Transaction | null;
  /** What a new transaction starts with, when it copies another. */
  draft?: TransactionDraft | null;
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
  draft = null,
  editBusy = false,
  isPreparing = false,
  prepareError = null,
  onRetryPrepare,
  onSuccess,
}: TransactionFormSheetProps) {
  const copy = useCopy(TRANSACTION_FORM_COPY);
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
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? copy.editTitle : copy.addTitle}
      hint={isEditing ? null : copy.hint}
      description={copy.description}
    >
      {open ? (
        isPreparing ? (
          <div
            aria-label={copy.preparing}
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
              {prepareError ?? copy.cannotOpen}
            </p>
            <div className="flex w-full gap-2.5 pt-1 *:flex-1 max-md:*:h-11">
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                {copy.close}
              </Button>
              {onRetryPrepare ? (
                <Button onClick={onRetryPrepare}>
                  <RotateCcw
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.2}
                  />
                  {copy.retry}
                </Button>
              ) : null}
            </div>
          </div>
        ) : editBusy ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-body font-semibold text-text">
              {copy.stillSaving}
            </p>
            <p className="text-small text-text-muted">{copy.waitAndReopen}</p>
            <Button
              variant="secondary"
              onClick={closeCurrentOpening}
              className="mt-1 w-full max-md:h-11"
            >
              {copy.close}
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
            draft={draft}
            onSuccess={onSuccess}
          />
        )
      ) : null}
    </FormOverlay>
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
  draft,
  onSuccess,
}: {
  onClose: () => void;
  workspaceId: string;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  initialKind: EntryKind;
  editingTransaction: Transaction | null;
  draft: TransactionDraft | null;
  onSuccess?: (message: string) => void;
}) {
  const isEditing = Boolean(editingTransaction);
  const copy = useCopy(TRANSACTION_FORM_COPY);
  const categoryForm = useCopy(CATEGORY_FORM_COPY);
  const unreadableAmount = useCopy(UNREADABLE_AMOUNT);
  const confirmDropSplitId = useId();
  const categoryFieldId = useId();

  const queryClient = useQueryClient();
  const createMutation = useCreateTransactionMutation(workspaceId);
  const replaceMutation = useReplaceTransactionMutation(workspaceId, timezone);
  const draftStatus = useRowDraftStatus(
    workspaceId,
    editingTransaction,
    replaceMutation.isPending || replaceMutation.isSuccess,
  );

  // An edit keeps the wallets that it holds, also once they are archived.
  const pickable = pickableWallets(
    wallets,
    editingTransaction?.walletId,
    editingTransaction?.toWalletId,
  );
  /** A wallet of a draft that no picker offers is left to choose again. */
  const offered = (id: string | null | undefined) =>
    id && pickable.some((w) => w.id === id) ? id : id ? '' : undefined;
  const defaultWallet = pickable[0]?.id ?? '';
  const secondWallet = pickable.find((w) => w.id !== defaultWallet)?.id ?? '';
  const defaultCategory =
    categories.find((c) => c.kind === initialKind)?.id ?? '';
  const editParts = editingTransaction
    ? toFormDateTimeParts(editingTransaction.occurredAt, timezone)
    : null;

  // The fields start from the transaction that is edited, or from the draft.
  // The date and the split come from the edited one alone.
  const start = editingTransaction ?? draft;

  // An adjustment is never edited, so what starts the form is of a kind of it.
  const [kind, setKind] = useState<EntryKind>(
    (start?.kind as EntryKind | undefined) ?? initialKind,
  );
  const [amount, setAmount] = useState<bigint | null>(start?.amount ?? null);
  const [amountStatus, setAmountStatus] = useState<
    'empty' | 'valid' | 'invalid'
  >(start ? 'valid' : 'empty');
  const [title, setTitle] = useState(start?.title ?? '');
  const [categoryId, setCategoryId] = useState(
    start?.categoryId ?? defaultCategory,
  );
  const [walletId, setWalletId] = useState(
    offered(start?.walletId) ?? defaultWallet,
  );
  const [toWalletId, setToWalletId] = useState(
    offered(start?.toWalletId) ?? secondWallet,
  );
  const [dateStr, setDateStr] = useState(
    editParts?.date ?? getTodayIsoDate(timezone),
  );
  const [timeStr, setTimeStr] = useState(
    editParts?.time ?? getCurrentTimeHHmm(timezone),
  );
  const [note, setNote] = useState(start?.note ?? '');
  const [confirmDropSplit, setConfirmDropSplit] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingCategory, setCreatingCategory] = useState(false);
  // Which of the two wallet fields asked for a new wallet.
  const [addingWallet, setAddingWallet] = useState(false);
  const [askedByTarget, setAskedByTarget] = useState(false);
  const walletFieldId = useId();
  const toWalletFieldId = useId();
  const addWalletTo = (target: boolean) => ({
    label: copy.addWallet,
    onSelect: () => {
      setAskedByTarget(target);
      setAddingWallet(true);
    },
  });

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

  function handleKindChange(nextKind: EntryKind) {
    setKind(nextKind);
    setConfirmDropSplit(false);
    setFieldErrors({});
    setFormError(null);
    if (nextKind === 'transfer') {
      if (!toWalletId || toWalletId === walletId) {
        const other = pickable.find((w) => w.id !== walletId)?.id ?? '';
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
      ? copy.deleted
      : draftStatus.isExternalBusy
        ? copy.busy
        : draftStatus.isSuperseded
          ? copy.superseded
          : null
    : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (editingTransaction) {
      if (isRowDeleted(queryClient, workspaceId, editingTransaction.id)) {
        setFormError(copy.deleted);
        return;
      }
      if (isRowBusy(queryClient, workspaceId, editingTransaction.id)) {
        setFormError(copy.busy);
        return;
      }
      if (
        isRowSnapshotSuperseded(queryClient, workspaceId, editingTransaction)
      ) {
        setFormError(copy.superseded);
        return;
      }
    }

    const nextErrors: FieldErrors = {};
    if (amount === null || amount <= 0n) {
      if (amountStatus !== 'invalid') {
        nextErrors.amount = copy.fieldIssues.amount;
      } else {
        nextErrors.amount = unreadableAmount;
      }
    } else if (
      kind === 'expense' &&
      existingSplit &&
      amount > existingSplit.totalAmount
    ) {
      nextErrors.amount = copy.overSplit;
    }

    if (!dateStr || !timeStr) {
      nextErrors.occurredAt = copy.chooseDateTime;
    }

    if (kind !== 'transfer' && !categoryId) {
      nextErrors.categoryId = copy.fieldIssues.categoryId;
    }
    if (!walletId) {
      nextErrors.walletId = copy.chooseWallet;
    }
    if (kind === 'transfer') {
      if (!toWalletId) {
        nextErrors.toWalletId = copy.chooseTargetWallet;
      } else if (toWalletId === walletId) {
        nextErrors.toWalletId = copy.fieldIssues.toWalletId;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (convertingSplitKind && !confirmDropSplit) {
      setFormError(copy.confirmDropFirst);
      return;
    }

    const dateTimeChanged =
      !editParts || dateStr !== editParts.date || timeStr !== editParts.time;
    const occurredAt = dateTimeChanged
      ? localDateTimeToIsoOffset(dateStr, timeStr, timezone)
      : editingTransaction!.occurredAt;

    if (!occurredAt) {
      setFieldErrors({ occurredAt: copy.timeSkipped });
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
          schemaErrors[key] = copy.fieldIssues[key];
        }
      }
      setFieldErrors(schemaErrors);
      if (Object.keys(schemaErrors).length === 0) {
        setFormError(copy.checkAgain);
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
        onSuccess?.(result.superseded ? copy.changedElsewhere : copy.updated);
      } else {
        await createMutation.mutateAsync(validInput);
        onClose();
        onSuccess?.(copy.added);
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
              apiFieldErrors[key] = copy.fieldIssues[key];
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
      setFormError(copy.saveFailed);
    }
  }

  const walletOptions = pickable.map(walletOption);

  // The category form stands beside this one: a submit in it must not bubble
  // into this form, as it would through a child.
  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <fieldset disabled={isPending} className="contents">
          <SegmentedControl
            label={copy.kindField}
            size="md"
            stretch
            value={kind}
            options={(['expense', 'income', 'transfer'] as const).map(
              (option) => ({
                value: option,
                label: copy.kinds[option],
                disabled: isPending,
              }),
            )}
            onValueChange={(next) => handleKindChange(next as EntryKind)}
          />

          <MoneyInput
            // The board edges the panel, which the sheet in Dark needs.
            className="border border-border"
            label={copy.amount}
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
                  {copy.dropSplitWarning(
                    existingSplit.peopleCount,
                    copy.kinds[kind],
                  )}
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
                  <span>{copy.dropSplitConfirm}</span>
                </label>
              </div>
            ) : (
              <p
                className={cn(
                  NOTICE,
                  'flex flex-wrap items-baseline gap-1 bg-surface-2 text-text-2 dark:bg-surface-3',
                )}
              >
                <span>{copy.keptSplit(existingSplit.peopleCount)}</span>
                <AmountText
                  amount={existingSplit.totalAmount}
                  className="text-small leading-[19px] font-semibold"
                />
              </p>
            )
          ) : null}

          <Input
            label={copy.name}
            placeholder={copy.namePlaceholder}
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
                id={categoryFieldId}
                label={copy.category}
                placeholder={copy.categoryEmpty}
                options={filteredCategories.map(categoryOption)}
                value={categoryId || null}
                disabled={isPending}
                error={fieldErrors.categoryId}
                onValueChange={(next) => {
                  setCategoryId(next);
                  clearError('categoryId');
                }}
                action={{
                  label: categoryForm.title,
                  onSelect: () => setCreatingCategory(true),
                }}
              />
            ) : null}
            <Select
              id={walletFieldId}
              label={kind === 'transfer' ? copy.fromWallet : copy.wallet}
              placeholder={copy.walletEmpty}
              options={walletOptions}
              value={walletId || null}
              disabled={isPending}
              error={fieldErrors.walletId}
              onValueChange={(next) => {
                setWalletId(next);
                clearError('walletId');
              }}
              action={addWalletTo(false)}
            />
            {kind === 'transfer' ? (
              <Select
                id={toWalletFieldId}
                label={copy.toWallet}
                placeholder={copy.toWalletEmpty}
                options={walletOptions}
                value={toWalletId || null}
                disabled={isPending}
                error={fieldErrors.toWalletId}
                onValueChange={(next) => {
                  setToWalletId(next);
                  clearError('toWalletId');
                }}
                action={addWalletTo(true)}
              />
            ) : null}
          </div>

          {kind === 'transfer' && pickable.length < 2 ? (
            <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
              {copy.oneWallet}
            </p>
          ) : null}

          <div className="grid grid-cols-2 items-start gap-3">
            <DatePicker
              label={copy.date}
              today={getTodayIsoDate(timezone)}
              value={dateStr || null}
              disabled={isPending}
              onValueChange={(next) => {
                setDateStr(next);
                clearError('occurredAt');
              }}
            />
            <TimePicker
              label={copy.time}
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
            <p
              role="alert"
              className="-mt-2 text-small font-medium text-danger"
            >
              {fieldErrors.occurredAt}
            </p>
          ) : null}

          <Input
            label={copy.note}
            placeholder={copy.notePlaceholder}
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
            <p
              role="alert"
              className={cn(NOTICE, 'bg-danger-soft text-danger')}
            >
              {draftBlockedMessage ?? formError}
            </p>
          ) : null}
        </fieldset>

        <DialogActions divided className={FORM_ACTIONS}>
          <Button variant="secondary" onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button type="submit" loading={isPending}>
            {isEditing ? copy.saveChanges : copy.save}
          </Button>
        </DialogActions>
      </form>
      <WalletForm
        open={addingWallet}
        onOpenChange={setAddingWallet}
        workspaceId={workspaceId}
        returnFocusTo={askedByTarget ? toWalletFieldId : walletFieldId}
        onCreated={(created) => {
          if (askedByTarget) {
            setToWalletId(created.id);
            clearError('toWalletId');
          } else {
            setWalletId(created.id);
            clearError('walletId');
          }
        }}
      />
      {kind !== 'transfer' ? (
        <CategoryForm
          open={creatingCategory}
          onOpenChange={setCreatingCategory}
          returnFocusTo={categoryFieldId}
          workspaceId={workspaceId}
          kind={kind}
          onCreated={(created) => {
            setCategoryId(created.id);
            clearError('categoryId');
          }}
        />
      ) : null}
    </>
  );
}
