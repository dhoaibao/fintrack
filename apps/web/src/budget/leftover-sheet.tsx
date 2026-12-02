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
} from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import {
  FORM_ACTIONS,
  FormOverlay,
  walletOption,
} from '../transactions/transaction-form-sheet.js';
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

const NOTICE = 'rounded-control px-3.5 py-2.5 text-small font-medium';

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
  const [amount, setAmount] = useState<bigint | null>(offer.amount);
  const list = wallets.data ?? [];
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (amount === null || amount <= 0n) {
      found.amount = AUTOMATION_COPY.needAmount;
    } else if (amount > offer.amount) {
      found.amount = limitText(offer.amount);
    }
    if (!list.some((wallet) => wallet.id === walletId)) {
      found.walletId = AUTOMATION_COPY.needWallet;
    }
    if (!list.some((wallet) => wallet.id === toWalletId)) {
      found.toWalletId = AUTOMATION_COPY.needWallet;
    } else if (toWalletId === walletId) {
      found.toWalletId = AUTOMATION_COPY.sameWallet;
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
          label={AUTOMATION_COPY.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={pending}
          error={errors.amount}
          hint={`Tối đa ${formatVnd(offer.amount)} ₫`}
          onValueChange={(next) => {
            setAmount(next);
            setErrors((previous) => without(previous, 'amount'));
          }}
        />
        {wallets.data ? (
          <div className="grid grid-cols-2 items-start gap-3">
            <Select
              label={AUTOMATION_COPY.from}
              placeholder={AUTOMATION_COPY.walletEmpty}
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
              label={AUTOMATION_COPY.to}
              placeholder={AUTOMATION_COPY.walletEmpty}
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
              {BUDGET_COPY.walletsError}
            </p>
            <Button
              variant="secondary"
              className="max-md:h-11"
              onClick={wallets.retry}
            >
              {BUDGET_COPY.retry}
            </Button>
          </div>
        ) : (
          <div role="status" aria-label={BUDGET_COPY.walletsLoading}>
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
        )}
        {wallets.data && list.length < 2 ? (
          <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
            {AUTOMATION_COPY.noWallets}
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
          {AUTOMATION_COPY.cancel}
        </Button>
        <Button type="submit" loading={pending} disabled={list.length < 2}>
          {AUTOMATION_COPY.submit}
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
  return (
    <FormOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      title={AUTOMATION_COPY.offerAction}
      hint={AUTOMATION_COPY.sheetText}
      description={AUTOMATION_COPY.sheetText}
    >
      {open ? (
        <>
          <SheetNote text={AUTOMATION_COPY.sheetText} />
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
