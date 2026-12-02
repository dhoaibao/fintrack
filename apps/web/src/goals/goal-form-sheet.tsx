/** The form of a goal and of the emergency fund (ADR-036). */
import {
  addMonths,
  DEFAULT_EMERGENCY_MONTHS,
  goalIconSchema,
  MAX_CONTRIBUTION_DAY,
  MAX_EMERGENCY_MONTHS,
  MAX_VND_AMOUNT,
  monthOf,
  newWalletNameSchema,
  type CreateGoalInput,
  type Goal,
  type GoalAutoInput,
  type GoalIcon,
  type GoalKind,
  type GoalsView,
  type UpdateGoalInput,
  type Wallet,
} from '@fintrack/shared';
import {
  Button,
  cn,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Input,
  MoneyInput,
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Switch } from '../ai-providers/switch.js';
import { createGoal, deleteGoal, updateGoal } from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import {
  AmountField,
  errorMessage,
  SelectField,
  serverErrors,
  useAmountText,
  without,
} from './fields.js';
import {
  FIELD_ERRORS,
  FORM_COPY,
  ICON_LABELS,
  NOTICES,
  WALLET_TYPE_LABELS,
} from './form-copy.js';
import { useGoalWrite, type GoalWriteOutcome } from './queries.js';
import { GOAL_LOOKS } from './visuals.js';

/** The wallet choice that creates one with the goal. */
const NEW_WALLET = 'new';
/** How far ahead a deadline can be picked. */
const DEADLINE_YEARS = 30;

type WalletType = keyof typeof WALLET_TYPE_LABELS;

export interface GoalFormProps {
  userId: string;
  workspaceId: string;
  timezone: string;
  view: GoalsView;
  wallets: readonly Wallet[];
  kind: GoalKind;
  /** The goal that is edited; null for a new one. */
  goal: Goal | null;
  /** Opens with auto-contribution on, with this amount when one is given. */
  turnOnAuto?: { amount: bigint | null };
  onClose: () => void;
  onSaved: (notice: string) => void;
  /** After a delete: the goal's own screen has nothing left to show. */
  onRemoved?: () => void;
}

export function goalFormTitle(kind: GoalKind, editing: boolean): string {
  if (kind === 'emergency') {
    return editing ? FORM_COPY.editFundTitle : FORM_COPY.createFundTitle;
  }
  return editing ? FORM_COPY.editTitle : FORM_COPY.createTitle;
}

/** Wallets that a new goal may take: no credit card, and no goal's wallet. */
function freeWallets(wallets: readonly Wallet[], view: GoalsView) {
  const taken = new Set(
    [view.emergency, ...view.goals].map((goal) => goal?.walletId),
  );
  return wallets.filter(
    (wallet) => wallet.type !== 'credit' && !taken.has(wallet.id),
  );
}

export function GoalForm({
  userId,
  workspaceId,
  timezone,
  view,
  wallets,
  kind,
  goal,
  turnOnAuto,
  onClose,
  onSaved,
  onRemoved,
}: GoalFormProps) {
  const writes = useGoalWrite(userId, workspaceId);
  const thisMonth = monthOf(getTodayIsoDate(timezone));
  const stored = goal?.auto ?? null;

  const [name, setName] = useState(goal?.name ?? '');
  const [icon, setIcon] = useState<GoalIcon>(goal?.icon ?? 'gift');
  const [target, setTarget] = useState<bigint | null>(goal?.target ?? null);
  // A new goal starts a year ahead, which is a deadline the API takes.
  const [deadline, setDeadline] = useState(
    goal?.deadline ?? addMonths(thisMonth, 12),
  );
  const [months, setMonths] = useState(
    goal?.months ?? DEFAULT_EMERGENCY_MONTHS,
  );
  const free = freeWallets(wallets, view);
  const [walletChoice, setWalletChoice] = useState(NEW_WALLET);
  const [walletName, setWalletName] = useState('');
  const [walletType, setWalletType] = useState<WalletType>('bank');
  const opening = useAmountText(null);

  const [autoOn, setAutoOn] = useState(
    turnOnAuto ? true : (stored?.enabled ?? false),
  );
  const autoAmount = useAmountText(
    turnOnAuto?.amount ?? stored?.amount ?? null,
  );
  const [autoDay, setAutoDay] = useState(stored?.day ?? 5);
  const goalWallet = goal?.walletId ?? walletChoice;
  const sources = wallets.filter(
    (wallet) => wallet.type !== 'credit' && wallet.id !== goalWallet,
  );
  const [autoWallet, setAutoWallet] = useState(stored?.walletId ?? '');
  // The first wallet that can pay, until the user picks one.
  const chosenSource = sources.some(({ id }) => id === autoWallet)
    ? autoWallet
    : autoWallet === ''
      ? (sources[0]?.id ?? '')
      : '';

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  function edited(field: string) {
    setFormError(null);
    setErrors((previous) => without(previous, field));
  }

  /** The auto-contribution as the form has it, or the fields that are wrong. */
  function readAuto(found: Record<string, string>): GoalAutoInput | null {
    const amount = autoAmount.read();
    if (amount === null) found['auto.amount'] = FIELD_ERRORS['auto.amount']!;
    if (!chosenSource) {
      found['auto.walletId'] = FIELD_ERRORS['auto.walletId']!;
    }
    return amount === null || !chosenSource
      ? null
      : {
          enabled: autoOn,
          amount,
          day: autoDay,
          walletId: chosenSource,
        };
  }

  /**
   * What to send about auto-contribution: nothing when it was never set and is
   * off, or when nothing of it changed.
   */
  function autoChange(
    found: Record<string, string>,
  ): GoalAutoInput | undefined {
    if (!autoOn) {
      // Turning it off keeps what was set, so one switch turns it on again.
      return stored?.enabled
        ? {
            enabled: false,
            amount: stored.amount,
            day: stored.day,
            walletId: stored.walletId,
          }
        : undefined;
    }
    const next = readAuto(found);
    if (!next) return undefined;
    const same =
      stored?.enabled === true &&
      stored.amount === next.amount &&
      stored.day === next.day &&
      stored.walletId === next.walletId;
    return same ? undefined : next;
  }

  function checkOwnFields(found: Record<string, string>) {
    if (kind !== 'sinking') return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) found.name = FIELD_ERRORS.name!;
    if (target === null || target <= 0n || target > MAX_VND_AMOUNT) {
      found.target = FIELD_ERRORS.target!;
    }
    if (deadline < thisMonth && deadline !== goal?.deadline) {
      found.deadline = FIELD_ERRORS.deadline!;
    }
  }

  async function finish(outcome: GoalWriteOutcome | null, notice: string) {
    // Null: another goal write was on its way, and this one was not sent.
    if (!outcome) return false;
    if (outcome.ok) {
      onClose();
      onSaved(notice);
      return true;
    }
    const fields = serverErrors(outcome.cause, FIELD_ERRORS);
    if (Object.keys(fields).length > 0) setErrors(fields);
    else setFormError(errorMessage(outcome.cause));
    return false;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writes.pending) return;
    setFormError(null);
    const found: Record<string, string> = {};
    checkOwnFields(found);

    if (goal) {
      const auto = autoChange(found);
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      const patch: UpdateGoalInput = {};
      if (kind === 'sinking') {
        if (name.trim() !== goal.name) patch.name = name.trim();
        if (icon !== goal.icon) patch.icon = icon;
        if (target !== goal.target) patch.target = target!;
        if (deadline !== goal.deadline) patch.deadline = deadline;
      } else if (months !== goal.months) {
        patch.months = months;
      }
      if (auto) patch.auto = auto;
      if (Object.keys(patch).length === 0) {
        onClose();
        return;
      }
      await finish(
        await writes.run(() => updateGoal(workspaceId, goal.id, patch)),
        NOTICES.saved,
      );
      return;
    }

    const balance = opening.read({ zero: true });
    if (walletChoice === NEW_WALLET) {
      if (!newWalletNameSchema.safeParse(walletName).success) {
        found['newWallet.name'] = FIELD_ERRORS['newWallet.name']!;
      }
      if (balance === null) {
        found['newWallet.openingBalance'] =
          FIELD_ERRORS['newWallet.openingBalance']!;
      }
    } else if (!free.some(({ id }) => id === walletChoice)) {
      found.walletId = FIELD_ERRORS.walletId!;
    }
    const auto = autoOn ? readAuto(found) : null;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const wallet =
      walletChoice === NEW_WALLET
        ? {
            newWallet: {
              name: walletName.trim(),
              type: walletType,
              openingBalance: balance!,
            },
          }
        : { walletId: walletChoice };
    const shared = { ...wallet, ...(auto && { auto }) };
    const input: CreateGoalInput =
      kind === 'emergency'
        ? { kind, months, ...shared }
        : {
            kind,
            name: name.trim(),
            icon,
            target: target!,
            deadline,
            ...shared,
          };
    await finish(
      await writes.run(() => createGoal(workspaceId, input)),
      NOTICES.created,
    );
  }

  async function remove() {
    setConfirming(false);
    const outcome = await writes.run(() => deleteGoal(workspaceId, goal!.id));
    if (await finish(outcome, NOTICES.removed)) onRemoved?.();
  }

  const [deadlineYear, deadlineMonth] = deadline.split('-') as [string, string];
  const firstYear = Number(thisMonth.slice(0, 4));
  const years = [
    ...new Set([
      Number(deadlineYear),
      ...Array.from(
        { length: DEADLINE_YEARS },
        (_, index) => firstYear + index,
      ),
    ]),
  ].sort((a, b) => a - b);
  const storedWalletName = wallets.find(
    (wallet) => wallet.id === goal?.walletId,
  )?.name;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={writes.pending} className="contents">
        {kind === 'sinking' ? (
          <>
            <Input
              label={FORM_COPY.name}
              placeholder={FORM_COPY.namePlaceholder}
              value={name}
              maxLength={100}
              error={errors.name}
              onChange={(event) => {
                setName(event.target.value);
                edited('name');
              }}
            />
            <div
              role="radiogroup"
              aria-label={FORM_COPY.icon}
              className="flex flex-wrap gap-2"
            >
              {goalIconSchema.options.map((option) => {
                const look = GOAL_LOOKS[option];
                const selected = option === icon;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={ICON_LABELS[option]}
                    onClick={() => setIcon(option)}
                    className={cn(
                      'flex size-11 cursor-pointer items-center justify-center rounded-full border-2 outline-hidden focus-visible:shadow-button-ring',
                      look.bg,
                      look.fg,
                      selected ? 'border-ink-900' : 'border-transparent',
                    )}
                  >
                    <look.Icon
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={2}
                    />
                  </button>
                );
              })}
            </div>
            <MoneyInput
              label={FORM_COPY.target}
              kind="transfer"
              value={target}
              disabled={writes.pending}
              error={errors.target}
              onValueChange={(next) => {
                setTarget(next);
                edited('target');
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label={FORM_COPY.deadlineMonth}
                value={deadlineMonth}
                error={errors.deadline}
                onChange={(value) => {
                  setDeadline(`${deadlineYear}-${value}`);
                  edited('deadline');
                }}
              >
                {Array.from({ length: 12 }, (_, index) =>
                  String(index + 1).padStart(2, '0'),
                ).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={FORM_COPY.deadlineYear}
                value={deadlineYear}
                onChange={(value) => {
                  setDeadline(`${value}-${deadlineMonth}`);
                  edited('deadline');
                }}
              >
                {years.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </SelectField>
            </div>
          </>
        ) : (
          <SelectField
            label={FORM_COPY.months}
            value={String(months)}
            error={errors.months}
            onChange={(value) => {
              setMonths(Number(value));
              edited('months');
            }}
          >
            {Array.from(
              { length: MAX_EMERGENCY_MONTHS },
              (_, index) => index + 1,
            ).map((value) => (
              <option key={value} value={value}>
                {value} tháng
              </option>
            ))}
          </SelectField>
        )}

        {goal ? (
          <div className="flex flex-col gap-1">
            <span className="text-small font-semibold">{FORM_COPY.wallet}</span>
            <span className="text-legacy-body font-medium text-ink-700">
              {storedWalletName ?? '—'}
            </span>
          </div>
        ) : (
          <SelectField
            label={FORM_COPY.wallet}
            value={walletChoice}
            error={errors.walletId}
            onChange={(value) => {
              setWalletChoice(value);
              edited('walletId');
            }}
          >
            <option value={NEW_WALLET}>{FORM_COPY.newWallet}</option>
            {free.map((wallet) => (
              <option key={wallet.id} value={wallet.id}>
                {wallet.name}
              </option>
            ))}
          </SelectField>
        )}

        {!goal && walletChoice === NEW_WALLET ? (
          <>
            <Input
              label={FORM_COPY.walletName}
              value={walletName}
              maxLength={100}
              error={errors['newWallet.name']}
              onChange={(event) => {
                setWalletName(event.target.value);
                edited('newWallet.name');
              }}
            />
            <SelectField
              label={FORM_COPY.walletType}
              value={walletType}
              onChange={(value) => setWalletType(value as WalletType)}
            >
              {Object.entries(WALLET_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            <AmountField
              label={FORM_COPY.openingBalance}
              text={opening.text}
              error={errors['newWallet.openingBalance']}
              onChange={(text) => {
                opening.setText(text);
                edited('newWallet.openingBalance');
              }}
            />
            <p className="-mt-2 text-small text-ink-600">
              {FORM_COPY.openingHint}
            </p>
          </>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-ink-200 pt-4">
          <Switch
            checked={autoOn}
            disabled={writes.pending}
            onChange={(next) => {
              setAutoOn(next);
              setFormError(null);
              // Only what the auto fields said; the others still stand.
              setErrors((previous) =>
                Object.fromEntries(
                  Object.entries(previous).filter(
                    ([field]) => !field.startsWith('auto.'),
                  ),
                ),
              );
            }}
            className="min-h-11 justify-between"
          >
            <span className="order-first">{FORM_COPY.auto}</span>
          </Switch>
          {autoOn ? (
            <>
              <p className="text-small text-ink-600">{FORM_COPY.autoHint}</p>
              <AmountField
                label={FORM_COPY.autoAmount}
                text={autoAmount.text}
                error={errors['auto.amount']}
                onChange={(text) => {
                  autoAmount.setText(text);
                  edited('auto.amount');
                }}
              />
              <SelectField
                label={FORM_COPY.autoDay}
                value={String(autoDay)}
                onChange={(value) => setAutoDay(Number(value))}
              >
                {Array.from(
                  { length: MAX_CONTRIBUTION_DAY },
                  (_, index) => index + 1,
                ).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={FORM_COPY.autoWallet}
                value={chosenSource}
                error={errors['auto.walletId']}
                onChange={(value) => {
                  setAutoWallet(value);
                  edited('auto.walletId');
                }}
              >
                <option value="">{FORM_COPY.walletEmpty}</option>
                {sources.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </SelectField>
              {sources.length === 0 ? (
                <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
                  {FORM_COPY.noSource}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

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
          className="flex-1 font-bold"
        >
          {FORM_COPY.save}
        </Button>
      </div>

      {goal ? (
        <div className="flex flex-col border-t border-ink-200 pt-4">
          <Button
            variant="danger"
            size="md"
            disabled={writes.pending}
            onClick={() => setConfirming(true)}
            className="font-bold"
          >
            {FORM_COPY.remove}
          </Button>
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogContent alert>
              <DialogIcon>
                <Trash2 />
              </DialogIcon>
              <DialogTitle className="break-words">
                {FORM_COPY.removeTitle(goal.name)}
              </DialogTitle>
              <DialogDescription>{FORM_COPY.removeText}</DialogDescription>
              <DialogActions>
                <Button
                  variant="danger-solid"
                  disabled={writes.pending}
                  onClick={() => void remove()}
                >
                  {FORM_COPY.removeConfirm}
                </Button>
                <DialogCancel asChild>
                  <Button variant="secondary">{FORM_COPY.cancel}</Button>
                </DialogCancel>
              </DialogActions>
            </DialogContent>
          </Dialog>
        </div>
      ) : null}
    </form>
  );
}
