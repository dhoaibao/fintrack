/** "Góp thêm" and "Rút ra": one transfer, dated now (ADR-036). */
import {
  MAX_VND_AMOUNT,
  type Goal,
  type GoalContributionInput,
  type Wallet,
} from '@fintrack/shared';
import { Button, MoneyInput } from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { contributeToGoal } from '../lib/api.js';
import { errorMessage, SelectField, serverErrors, without } from './fields.js';
import { CONTRIBUTION_COPY, FORM_COPY, NOTICES } from './form-copy.js';
import { useGoalWrite } from './queries.js';

export interface ContributionFormProps {
  userId: string;
  workspaceId: string;
  goal: Goal;
  direction: GoalContributionInput['direction'];
  wallets: readonly Wallet[];
  onClose: () => void;
  onSaved: (notice: string) => void;
}

export function ContributionForm({
  userId,
  workspaceId,
  goal,
  direction,
  wallets,
  onClose,
  onSaved,
}: ContributionFormProps) {
  const writes = useGoalWrite(userId, workspaceId);
  const adds = direction === 'in';
  // Money for a goal never comes from a card; it may go to one.
  const choices = wallets.filter(
    (wallet) =>
      wallet.id !== goal.walletId && !(adds && wallet.type === 'credit'),
  );
  const [amount, setAmount] = useState<bigint | null>(null);
  const [walletId, setWalletId] = useState(() => {
    const usual = choices.find(({ id }) => id === goal.auto?.walletId);
    return (usual ?? choices[0])?.id ?? '';
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // The server refused the amount. Its message is worked out as it is drawn,
  // from the goal as the screen holds it by then, not as it was when sent.
  const [amountRefused, setAmountRefused] = useState(false);
  const empty = !adds && goal.saved <= 0n;

  const amountProblem = () => {
    if (amount === null || amount <= 0n || amount > MAX_VND_AMOUNT) {
      return CONTRIBUTION_COPY.amountError;
    }
    return !adds && amount > goal.saved
      ? CONTRIBUTION_COPY.tooMuch(goal.saved)
      : null;
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writes.pending || empty) return;
    setFormError(null);
    setAmountRefused(false);
    const found: Record<string, string> = {};
    const problem = amountProblem();
    if (problem) found.amount = problem;
    if (!choices.some(({ id }) => id === walletId)) {
      found.walletId = CONTRIBUTION_COPY.walletError;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const outcome = await writes.run(() =>
      contributeToGoal(workspaceId, goal.id, {
        direction,
        amount: amount!,
        walletId,
      }),
    );
    if (!outcome) return;
    if (outcome.ok) {
      onClose();
      onSaved(adds ? NOTICES.added(amount!) : NOTICES.taken(amount!));
      return;
    }
    const fields = serverErrors(outcome.cause, {
      amount: CONTRIBUTION_COPY.amountError,
      walletId: CONTRIBUTION_COPY.walletError,
    });
    const refused = fields.amount !== undefined;
    delete fields.amount;
    setAmountRefused(refused);
    if (Object.keys(fields).length > 0) setErrors(fields);
    else if (!refused) setFormError(errorMessage(outcome.cause));
  }

  const amountError =
    errors.amount ??
    (amountRefused
      ? adds
        ? CONTRIBUTION_COPY.amountError
        : CONTRIBUTION_COPY.tooMuch(goal.saved)
      : undefined);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={writes.pending} className="contents">
        <MoneyInput
          label={CONTRIBUTION_COPY.amount}
          kind="transfer"
          value={amount}
          autoFocus
          disabled={writes.pending || empty}
          error={amountError}
          onValueChange={(next) => {
            setAmount(next);
            setAmountRefused(false);
            setFormError(null);
            setErrors((previous) => without(previous, 'amount'));
          }}
        />
        <SelectField
          label={adds ? CONTRIBUTION_COPY.from : CONTRIBUTION_COPY.to}
          value={walletId}
          error={errors.walletId}
          onChange={setWalletId}
        >
          <option value="">{FORM_COPY.walletEmpty}</option>
          {choices.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name}
            </option>
          ))}
        </SelectField>
        <p className="text-small text-ink-600">{CONTRIBUTION_COPY.hint}</p>
        {empty || choices.length === 0 ? (
          <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
            {empty
              ? CONTRIBUTION_COPY.nothingSaved
              : CONTRIBUTION_COPY.noWallet}
          </p>
        ) : null}
        {formError ? (
          <p
            role="alert"
            className="rounded-md bg-danger-bg px-3.5 py-2.5 text-small font-medium text-danger-fg"
          >
            {formError}
          </p>
        ) : null}
      </fieldset>
      <div className="flex gap-2.5 pt-1">
        <Button
          variant="secondary"
          size="md"
          disabled={writes.pending}
          onClick={onClose}
          className="flex-1 font-bold"
        >
          {FORM_COPY.cancel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={writes.pending}
          disabled={empty || choices.length === 0}
          className="flex-1 font-bold"
        >
          {adds ? CONTRIBUTION_COPY.addSubmit : CONTRIBUTION_COPY.takeSubmit}
        </Button>
      </div>
    </form>
  );
}
