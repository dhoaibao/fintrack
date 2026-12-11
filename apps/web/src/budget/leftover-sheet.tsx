/** "Chuyển tiền dư": the owner's confirmation of the leftover offer (ADR-040). */
import {
  formatVnd,
  type BudgetAutomation,
  type Wallet,
} from '@fintrack/shared';
import {
  Button,
  DialogActions,
  MoneyInput,
  Select,
  Skeleton,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import {
  FORM_ACTIONS,
  FormOverlay,
  NOTICE,
  walletOption,
} from '../shell/form-overlay.js';
import { AUTOMATION_COPY, BUDGET_COPY, limitText } from './copy.js';
import { SheetNote } from './plan-settings.js';

type Offer = NonNullable<BudgetAutomation['leftover']>;
type Field = 'amount' | 'walletId' | 'toWalletId';

/** The wallets that money may move between, as their read stands. */
export interface MovableWallets {
  data: readonly Wallet[] | undefined;
  failed: boolean;
  retry: () => void;
}

/** What stays of the errors once a field is edited. */
function without(
  errors: Partial<Record<Field, string>>,
  field: Field,
): Partial<Record<Field, string>> {
  const rest = { ...errors };
  delete rest[field];
  return rest;
}

function LeftoverForm({
  offer,
  wallets,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  offer: Offer;
  wallets: MovableWallets;
  pending: boolean;
  error: string | null;
  onSubmit: (move: {
    amount: bigint;
    walletId: string;
    toWalletId: string;
  }) => void;
  onCancel: () => void;
}) {
  const words = useCopy(AUTOMATION_COPY);
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const [amount, setAmount] = useState<bigint | null>(offer.amount);
  const list = wallets.data ?? [];
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (amount === null || amount <= 0n) {
      found.amount = words.needAmount;
    } else if (amount > offer.amount) {
      found.amount = limitText(offer.amount, language);
    }
    if (!list.some((wallet) => wallet.id === walletId)) {
      found.walletId = words.needWallet;
    }
    if (!list.some((wallet) => wallet.id === toWalletId)) {
      found.toWalletId = words.needWallet;
    } else if (toWalletId === walletId) {
      found.toWalletId = words.sameWallet;
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || amount === null) return;
    onSubmit({ amount, walletId, toWalletId });
  }

  const options = list.map(walletOption);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <MoneyInput
          className="border border-border"
          label={words.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={pending}
          error={errors.amount}
          hint={words.atMost(formatVnd(offer.amount))}
          onValueChange={(next) => {
            setAmount(next);
            setErrors((previous) => without(previous, 'amount'));
          }}
        />
        {wallets.data ? (
          <div className="grid grid-cols-2 items-start gap-3">
            <Select
              label={words.from}
              placeholder={words.walletEmpty}
              options={options}
              value={walletId || null}
              disabled={pending}
              error={errors.walletId}
              onValueChange={(next) => {
                setWalletId(next);
                setErrors((previous) => without(previous, 'walletId'));
              }}
            />
            <Select
              label={words.to}
              placeholder={words.walletEmpty}
              options={options}
              value={toWalletId || null}
              disabled={pending}
              error={errors.toWalletId}
              onValueChange={(next) => {
                setToWalletId(next);
                setErrors((previous) => without(previous, 'toWalletId'));
              }}
            />
          </div>
        ) : wallets.failed ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <p role="alert" className="text-small text-text-2">
              {copy.walletsError}
            </p>
            <Button
              variant="secondary"
              className="max-md:h-11"
              onClick={wallets.retry}
            >
              {copy.retry}
            </Button>
          </div>
        ) : (
          <div role="status" aria-label={copy.walletsLoading}>
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
        )}
        {wallets.data && list.length < 2 ? (
          <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
            {words.noWallets}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {error}
          </p>
        ) : null}
      </fieldset>
      <DialogActions divided className={FORM_ACTIONS}>
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          {words.cancel}
        </Button>
        <Button type="submit" loading={pending} disabled={list.length < 2}>
          {words.submit}
        </Button>
      </DialogActions>
    </form>
  );
}

export function LeftoverSheet({
  open,
  offer,
  wallets,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  open: boolean;
  offer: Offer;
  wallets: MovableWallets;
  pending: boolean;
  error: string | null;
  onSubmit: (move: {
    amount: bigint;
    walletId: string;
    toWalletId: string;
  }) => void;
  onClose: () => void;
}) {
  const words = useCopy(AUTOMATION_COPY);
  return (
    <FormOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      title={words.offerAction}
      hint={words.sheetText}
      description={words.sheetText}
    >
      {open ? (
        <>
          <SheetNote text={words.sheetText} />
          <LeftoverForm
            offer={offer}
            wallets={wallets}
            pending={pending}
            error={error}
            onSubmit={onSubmit}
            onCancel={onClose}
          />
        </>
      ) : null}
    </FormOverlay>
  );
}
