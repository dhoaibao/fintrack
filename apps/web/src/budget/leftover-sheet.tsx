/** "Chuyển tiền dư": the owner's confirmation of the leftover offer (ADR-040). */
import type { BudgetAutomation, Wallet } from '@fintrack/shared';
import {
  Button,
  Dialog,
  DialogContent,
  MoneyInput,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { SelectField } from '../goals/fields.js';
import { AUTOMATION_COPY, limitText } from './copy.js';

type Offer = NonNullable<BudgetAutomation['leftover']>;
type Field = 'amount' | 'walletId' | 'toWalletId';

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
  /** The wallets that money may move between: no credit card. */
  wallets: readonly Wallet[];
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
    if (!wallets.some((wallet) => wallet.id === walletId)) {
      found.walletId = AUTOMATION_COPY.needWallet;
    }
    if (!wallets.some((wallet) => wallet.id === toWalletId)) {
      found.toWalletId = AUTOMATION_COPY.needWallet;
    } else if (toWalletId === walletId) {
      found.toWalletId = AUTOMATION_COPY.sameWallet;
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || amount === null) return;
    onSubmit({ amount, walletId, toWalletId });
  }

  const choices = (
    <>
      <option value="">{AUTOMATION_COPY.walletEmpty}</option>
      {wallets.map((wallet) => (
        <option key={wallet.id} value={wallet.id}>
          {wallet.name}
        </option>
      ))}
    </>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <MoneyInput
          label={AUTOMATION_COPY.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={pending}
          error={errors.amount}
          onValueChange={(next) => {
            setAmount(next);
            setErrors((previous) => without(previous, 'amount'));
          }}
        />
        <SelectField
          label={AUTOMATION_COPY.from}
          value={walletId}
          error={errors.walletId}
          onChange={(next) => {
            setWalletId(next);
            setErrors((previous) => without(previous, 'walletId'));
          }}
        >
          {choices}
        </SelectField>
        <SelectField
          label={AUTOMATION_COPY.to}
          value={toWalletId}
          error={errors.toWalletId}
          onChange={(next) => {
            setToWalletId(next);
            setErrors((previous) => without(previous, 'toWalletId'));
          }}
        >
          {choices}
        </SelectField>
        {wallets.length < 2 ? (
          <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
            {AUTOMATION_COPY.noWallets}
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-md bg-danger-bg px-3.5 py-2.5 text-small font-medium text-danger-fg"
          >
            {error}
          </p>
        ) : null}
      </fieldset>
      <div className="flex gap-2.5 pt-1">
        <Button
          variant="secondary"
          size="md"
          disabled={pending}
          onClick={onCancel}
          className="flex-1 font-bold"
        >
          {AUTOMATION_COPY.cancel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={pending}
          disabled={wallets.length < 2}
          className="flex-1 font-bold"
        >
          {AUTOMATION_COPY.submit}
        </Button>
      </div>
    </form>
  );
}

export function LeftoverSheet({
  offer,
  wallets,
  pending,
  error,
  phone,
  onSubmit,
  onClose,
}: {
  offer: Offer;
  wallets: readonly Wallet[];
  pending: boolean;
  error: string | null;
  phone: boolean;
  onSubmit: (move: {
    amount: bigint;
    walletId: string;
    toWalletId: string;
  }) => void;
  onClose: () => void;
}) {
  // A sheet and a dialog are one Radix primitive, so they share these parts.
  const content = (
    <>
      <SheetHeader>
        <SheetTitle>{AUTOMATION_COPY.offerAction}</SheetTitle>
      </SheetHeader>
      <SheetDescription className="text-body-sm text-ink-600">
        {AUTOMATION_COPY.sheetText}
      </SheetDescription>
      <LeftoverForm
        offer={offer}
        wallets={wallets}
        pending={pending}
        error={error}
        onSubmit={onSubmit}
        onCancel={onClose}
      />
    </>
  );
  const onOpenChange = (open: boolean) => {
    if (!open && !pending) onClose();
  };

  return phone ? (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(460px,100%)]">{content}</SheetContent>
    </Sheet>
  ) : (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(460px,calc(100%-2rem))] items-stretch gap-4 px-6 pt-5 pb-6 text-left">
        {content}
      </DialogContent>
    </Dialog>
  );
}
