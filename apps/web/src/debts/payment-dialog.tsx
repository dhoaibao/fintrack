/** "Ghi nhận đã trả": one payment as one transaction, dated now (ADR-037). */
import {
  amountDue,
  isWalletDebt,
  MAX_VND_AMOUNT,
  type Category,
  type Debt,
  type Wallet,
} from '@fintrack/shared';
import { MoneyInput, Select, cn } from '@fintrack/ui';
import { Info } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { without } from '../goals/fields.js';
import { payDebt } from '../lib/api.js';
import { pickableWallets } from '../lib/wallets.js';
import { NOTICE, categoryOption, walletOption } from '../shell/form-overlay.js';
import { nextRowOf } from './copy.js';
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

/**
 * What is left on the next schedule row; else a card's owed, or a loan's
 * minimum, capped at what is owed.
 */
function usualAmount(debt: Debt): bigint | null {
  const wanted = amountDue(
    debt.kind,
    debt.owed,
    debt.minPayment,
    nextRowOf(debt),
  );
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
  // A card or a Trả sau is paid by a transfer into its wallet (ADR-076).
  const isCard = isWalletDebt(debt.kind);
  // Paying a debt from a card only moves it.
  const choices = pickableWallets(wallets).filter(
    (wallet) => wallet.type !== 'credit',
  );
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
          className="border border-border"
          label={PAYMENT_COPY.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={pending || paidOff}
          error={amountError}
          hint={paidOff ? undefined : PAYMENT_COPY.most(debt.owed)}
          onValueChange={(next) => {
            setAmount(next);
            edited('amount');
          }}
        />
        <Select
          label={PAYMENT_COPY.wallet}
          placeholder={PAYMENT_COPY.walletEmpty}
          options={choices.map(walletOption)}
          value={walletId || null}
          disabled={pending}
          error={wrong.walletId}
          onValueChange={(value) => {
            setWalletId(value);
            edited('walletId');
          }}
        />
        {isCard ? null : (
          <Select
            label={PAYMENT_COPY.category}
            placeholder={PAYMENT_COPY.categoryEmpty}
            options={expenses.map(categoryOption)}
            value={categoryId || null}
            disabled={pending}
            error={wrong.categoryId}
            onValueChange={(value) => {
              setCategoryId(value);
              edited('categoryId');
            }}
          />
        )}
        <div className="flex items-start gap-3 rounded-notice border border-primary/30 bg-primary-soft px-4 py-3.5">
          <span
            aria-hidden="true"
            className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-primary"
          >
            <Info className="size-4" strokeWidth={2} />
          </span>
          <p className="min-w-0 text-small leading-[19px] text-text-2">
            {debt.kind === 'pay_later'
              ? PAYMENT_COPY.laterHint
              : isCard
                ? PAYMENT_COPY.cardHint
                : PAYMENT_COPY.loanHint}
          </p>
        </div>
        {paidOff || choices.length === 0 ? (
          <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
            {paidOff ? PAYMENT_COPY.nothingOwed : PAYMENT_COPY.noWallet}
          </p>
        ) : null}
        {formError ? <FormError>{formError}</FormError> : null}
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
