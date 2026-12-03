/** "Góp thêm" and "Rút ra": one transfer, dated now (ADR-036). */
import {
  MAX_VND_AMOUNT,
  type Goal,
  type GoalContributionInput,
  type Wallet,
} from '@fintrack/shared';
import {
  Button,
  cn,
  DialogActions,
  MoneyInput,
  SegmentedControl,
  Select,
} from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { contributeToGoal } from '../lib/api.js';
import { pickableWallets } from '../lib/wallets.js';
import { FORM_ACTIONS, NOTICE, walletOption } from '../shell/form-overlay.js';
import { errorMessage, serverErrors, without } from './fields.js';
import {
  ACTION_COPY,
  CONTRIBUTION_COPY,
  FORM_COPY,
  NOTICES,
} from './form-copy.js';
import { useGoalWrite } from './queries.js';

export interface ContributionFormProps {
  userId: string;
  workspaceId: string;
  goal: Goal;
  direction: GoalContributionInput['direction'];
  /** The segment: adding and withdrawing share the form. */
  onDirectionChange: (direction: GoalContributionInput['direction']) => void;
  wallets: readonly Wallet[];
  onClose: () => void;
  onSaved: (notice: string) => void;
}

export function ContributionForm({
  userId,
  workspaceId,
  goal,
  direction,
  onDirectionChange,
  wallets,
  onClose,
  onSaved,
}: ContributionFormProps) {
  const writes = useGoalWrite(userId, workspaceId);
  const adds = direction === 'in';
  // Money for a goal never comes from a card; it may go to one.
  const choices = pickableWallets(wallets).filter(
    (wallet) =>
      wallet.id !== goal.walletId && !(adds && wallet.type === 'credit'),
  );
  const [amount, setAmount] = useState<bigint | null>(null);
  const [picked, setWalletId] = useState('');
  // The wallet that pays the auto amount, else the first, until one is picked
  // that this direction takes.
  const usual = choices.find(({ id }) => id === goal.auto?.walletId);
  const walletId = choices.some(({ id }) => id === picked)
    ? picked
    : ((usual ?? choices[0])?.id ?? '');
  const own = wallets.find((wallet) => wallet.id === goal.walletId);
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

  function turn(next: string) {
    // What the other direction was told does not stand for this one, and
    // neither does the wallet picked for it: each turn shows its own default.
    setWalletId('');
    setErrors({});
    setFormError(null);
    setAmountRefused(false);
    onDirectionChange(next as GoalContributionInput['direction']);
  }

  const goalWallet = (
    <Select
      label={adds ? CONTRIBUTION_COPY.to : CONTRIBUTION_COPY.from}
      placeholder="—"
      options={own ? [walletOption(own)] : []}
      value={own?.id ?? null}
      disabled
    />
  );
  const otherWallet = (
    <Select
      label={adds ? CONTRIBUTION_COPY.from : CONTRIBUTION_COPY.to}
      placeholder={FORM_COPY.walletEmpty}
      options={choices.map(walletOption)}
      value={walletId || null}
      disabled={writes.pending}
      error={errors.walletId}
      onValueChange={(next) => {
        setWalletId(next);
        setErrors((previous) => without(previous, 'walletId'));
      }}
    />
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={writes.pending} className="contents">
        <SegmentedControl
          label={CONTRIBUTION_COPY.direction}
          size="md"
          stretch
          value={direction}
          options={[
            { value: 'in', label: ACTION_COPY.add, disabled: writes.pending },
            { value: 'out', label: ACTION_COPY.take, disabled: writes.pending },
          ]}
          onValueChange={turn}
        />
        <MoneyInput
          className="border border-border"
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
        <div className="grid grid-cols-2 items-start gap-3">
          {adds ? otherWallet : goalWallet}
          {adds ? goalWallet : otherWallet}
        </div>
        <p className="text-caption leading-[17px] font-medium text-text-muted">
          {CONTRIBUTION_COPY.hint}
        </p>
        {empty || choices.length === 0 ? (
          <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
            {empty
              ? CONTRIBUTION_COPY.nothingSaved
              : CONTRIBUTION_COPY.noWallet}
          </p>
        ) : null}
        {formError ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {formError}
          </p>
        ) : null}
      </fieldset>
      <DialogActions divided className={FORM_ACTIONS}>
        <Button variant="secondary" disabled={writes.pending} onClick={onClose}>
          {FORM_COPY.cancel}
        </Button>
        <Button
          type="submit"
          loading={writes.pending}
          disabled={empty || choices.length === 0}
        >
          {adds ? CONTRIBUTION_COPY.addSubmit : CONTRIBUTION_COPY.takeSubmit}
        </Button>
      </DialogActions>
    </form>
  );
}
