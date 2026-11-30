/** "Ghi nhận đã trả": one payment as one transaction, dated now (ADR-037). */
import {
  MAX_VND_AMOUNT,
  type Category,
  type Debt,
  type Wallet,
} from '@fintrack/shared';
import { MoneyInput } from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { SelectField, without } from '../goals/fields.js';
import { payDebt } from '../lib/api.js';
import { NOTICES, PAYMENT_COPY } from './form-copy.js';
import { FormButtons, FormError, type Save } from './form-parts.js';

export interface PaymentFormProps {
  workspaceId: string;
  /** As last read, so the most that can be paid is always the live figure. */
  debt: Debt;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  pending: boolean;
  save: Save;
  onClose: () => void;
}

/** A card's owed; a loan's minimum, capped at what is owed. */
function usualAmount(debt: Debt): bigint | null {
  const wanted =
    debt.kind === 'credit_card' || debt.minPayment === null
      ? debt.owed
      : debt.minPayment < debt.owed
        ? debt.minPayment
        : debt.owed;
  // What is owed comes from sums, and one payment has a cap.
  const capped = wanted < MAX_VND_AMOUNT ? wanted : MAX_VND_AMOUNT;
  return capped > 0n ? capped : null;
}

export function PaymentForm({
  workspaceId,
  debt,
  wallets,
  categories,
  pending,
  save,
  onClose,
}: PaymentFormProps) {
  const isCard = debt.kind === 'credit_card';
  // Paying a debt from a card only moves it.
  const choices = wallets.filter((wallet) => wallet.type !== 'credit');
  const expenses = categories.filter((category) => category.kind === 'expense');

  const [amount, setAmount] = useState(() => usualAmount(debt));
  const [walletId, setWalletId] = useState(choices[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(() => {
    const last = debt.lastPayment?.categoryId;
    return expenses.some(({ id }) => id === last) ? last! : '';
  });
  // Which fields are wrong; the words are built from the live figures.
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const paidOff = debt.owed <= 0n;

  const amountProblem = (): string | null => {
    if (amount === null || amount <= 0n || amount > MAX_VND_AMOUNT) {
      return 'invalid';
    }
    return amount > debt.owed ? 'tooMuch' : null;
  };
  const amountError =
    wrong.amount === undefined
      ? undefined
      : wrong.amount === 'tooMuch'
        ? PAYMENT_COPY.tooMuch(debt.owed)
        : PAYMENT_COPY.amountError;

  function edited(field: string) {
    setFormError(null);
    setWrong((previous) => without(previous, field));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || paidOff) return;
    setFormError(null);
    const found: Record<string, string> = {};
    const problem = amountProblem();
    if (problem) found.amount = problem;
    if (!choices.some(({ id }) => id === walletId)) {
      found.walletId = PAYMENT_COPY.walletError;
    }
    if (!isCard && categoryId === '') {
      found.categoryId = PAYMENT_COPY.categoryError;
    }
    setWrong(found);
    if (Object.keys(found).length > 0) return;

    const refusal = await save(
      () =>
        payDebt(workspaceId, debt.id, {
          amount: amount!,
          walletId,
          ...(!isCard && { categoryId }),
        }),
      NOTICES.paid(amount!),
    );
    if (!refusal) return;
    if ('line' in refusal) {
      setFormError(refusal.line);
      return;
    }
    // The debt can owe less than the screen last read.
    setWrong({
      ...refusal.fields,
      ...(refusal.fields.amount !== undefined && { amount: 'tooMuch' }),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <MoneyInput
          label={PAYMENT_COPY.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={pending || paidOff}
          error={amountError}
          onValueChange={(next) => {
            setAmount(next);
            edited('amount');
          }}
        />
        <SelectField
          label={PAYMENT_COPY.wallet}
          value={walletId}
          error={wrong.walletId}
          onChange={(value) => {
            setWalletId(value);
            edited('walletId');
          }}
        >
          <option value="">{PAYMENT_COPY.walletEmpty}</option>
          {choices.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name}
            </option>
          ))}
        </SelectField>
        {isCard ? null : (
          <SelectField
            label={PAYMENT_COPY.category}
            value={categoryId}
            error={wrong.categoryId}
            onChange={(value) => {
              setCategoryId(value);
              edited('categoryId');
            }}
          >
            <option value="">{PAYMENT_COPY.categoryEmpty}</option>
            {expenses.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
        )}
        <p className="text-small text-ink-600">
          {isCard ? PAYMENT_COPY.cardHint : PAYMENT_COPY.loanHint}
        </p>
        {paidOff || choices.length === 0 ? (
          <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
            {paidOff ? PAYMENT_COPY.nothingOwed : PAYMENT_COPY.noWallet}
          </p>
        ) : null}
        <FormError>{formError}</FormError>
      </fieldset>
      <FormButtons
        submit={PAYMENT_COPY.submit}
        pending={pending}
        disabled={paidOff || choices.length === 0}
        onCancel={onClose}
      />
    </form>
  );
}
