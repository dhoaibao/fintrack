/** The form of a goal and of the emergency fund (ADR-036). */
import {
  addMonths,
  DEFAULT_EMERGENCY_MONTHS,
  goalIconSchema,
  MAX_CONTRIBUTION_DAY,
  MAX_EMERGENCY_MONTHS,
  MAX_VND_AMOUNT,
  monthOf,
  neededPerMonth,
  newWalletNameSchema,
  type CreateGoalInput,
  type Goal,
  type GoalAutoInput,
  type GoalIcon,
  type GoalKind,
  type GoalsView,
  type Language,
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
  Select,
  Switch,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { createGoal, deleteGoal, updateGoal } from '../lib/api.js';
import { formatMonthChipLabel, getTodayIsoDate } from '../lib/date.js';
import { pickableWallets } from '../lib/wallets.js';
import { FORM_ACTIONS, NOTICE, walletOption } from '../shell/form-overlay.js';
import { monthText } from './copy.js';
import {
  errorMessage,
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

type WalletType = keyof typeof WALLET_TYPE_LABELS.vi;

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

export function goalFormTitle(
  kind: GoalKind,
  editing: boolean,
  language: Language = 'vi',
): string {
  const copy = FORM_COPY[language];
  if (kind === 'emergency') {
    return editing ? copy.editFundTitle : copy.createFundTitle;
  }
  return editing ? copy.editTitle : copy.createTitle;
}

/** Wallets that a new goal may take: no credit card, and no goal's wallet. */
function freeWallets(wallets: readonly Wallet[], view: GoalsView) {
  const taken = new Set(
    [view.emergency, ...view.goals].map((goal) => goal?.walletId),
  );
  return pickableWallets(wallets).filter(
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
  const copy = useCopy(FORM_COPY);
  const icons = useCopy(ICON_LABELS);
  const fieldErrors = useCopy(FIELD_ERRORS);
  const walletTypes = useCopy(WALLET_TYPE_LABELS);
  const notices = useCopy(NOTICES);
  const language = useLanguage();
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
  // The source that the goal holds stays listed, also once it is archived.
  const sources = pickableWallets(wallets, stored?.walletId).filter(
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
  // What asked for the removal, which gets the focus back if it is called off.
  const removeButton = useRef<HTMLButtonElement>(null);
  const hintId = useId();

  function edited(field: string) {
    setFormError(null);
    setErrors((previous) => without(previous, field));
  }

  /** The auto-contribution as the form has it, or the fields that are wrong. */
  function readAuto(found: Record<string, string>): GoalAutoInput | null {
    const amount = autoAmount.read();
    if (amount === null) found['auto.amount'] = fieldErrors['auto.amount']!;
    if (!chosenSource) {
      found['auto.walletId'] = fieldErrors['auto.walletId']!;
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
    if (!trimmed || trimmed.length > 100) found.name = fieldErrors.name!;
    if (target === null || target <= 0n || target > MAX_VND_AMOUNT) {
      found.target = fieldErrors.target!;
    }
    if (deadline < thisMonth && deadline !== goal?.deadline) {
      found.deadline = fieldErrors.deadline!;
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
    const fields = serverErrors(outcome.cause, fieldErrors);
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
        notices.saved,
      );
      return;
    }

    const balance = opening.read({ zero: true });
    if (walletChoice === NEW_WALLET) {
      if (!newWalletNameSchema.safeParse(walletName).success) {
        found['newWallet.name'] = fieldErrors['newWallet.name']!;
      }
      if (balance === null) {
        found['newWallet.openingBalance'] =
          fieldErrors['newWallet.openingBalance']!;
      }
    } else if (!free.some(({ id }) => id === walletChoice)) {
      found.walletId = fieldErrors.walletId!;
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
      notices.created,
    );
  }

  async function remove() {
    setConfirming(false);
    const outcome = await writes.run(() => deleteGoal(workspaceId, goal!.id));
    if (await finish(outcome, notices.removed)) onRemoved?.();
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
  const storedWallet = wallets.find((wallet) => wallet.id === goal?.walletId);
  // What each month must add, to say when the typed amount is enough. The
  // fund has no deadline to be in time for.
  const typed = autoAmount.read();
  const saved =
    goal?.saved ??
    (walletChoice === NEW_WALLET
      ? (opening.read({ zero: true }) ?? 0n)
      : (free.find(({ id }) => id === walletChoice)?.balance ?? 0n));
  const needed =
    kind === 'sinking' && target !== null && target > 0n
      ? neededPerMonth(saved, target, deadline, getTodayIsoDate(timezone))
      : 0n;
  const enough = needed > 0n && typed !== null && typed >= needed;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={writes.pending} className="contents">
        {kind === 'sinking' ? (
          <>
            <Input
              label={copy.name}
              placeholder={copy.namePlaceholder}
              value={name}
              maxLength={100}
              error={errors.name}
              onChange={(event) => {
                setName(event.target.value);
                edited('name');
              }}
            />
            <div className="flex flex-col gap-1.5">
              <span
                aria-hidden="true"
                className="text-small leading-[19px] font-semibold text-text-2"
              >
                {copy.icon}
              </span>
              <div
                role="radiogroup"
                aria-label={copy.icon}
                className="flex flex-wrap gap-2.5"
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
                      aria-label={icons[option]}
                      onClick={() => setIcon(option)}
                      className={cn(
                        'flex size-11 cursor-pointer items-center justify-center rounded-[12px] outline-hidden focus-visible:shadow-halo-button',
                        look.bg,
                        look.fg,
                        selected &&
                          'ring-2 ring-primary ring-offset-2 ring-offset-surface dark:ring-offset-surface-2',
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
            </div>
            <MoneyInput
              className="border border-border"
              label={copy.target}
              kind="transfer"
              value={target}
              disabled={writes.pending}
              error={errors.target}
              onValueChange={(next) => {
                setTarget(next);
                edited('target');
              }}
            />
            <div className="grid grid-cols-2 items-start gap-3">
              <Select
                label={copy.deadlineMonth}
                options={Array.from({ length: 12 }, (_, index) => ({
                  value: String(index + 1).padStart(2, '0'),
                  label: formatMonthChipLabel(`2000-${index + 1}`, language),
                }))}
                value={deadlineMonth}
                disabled={writes.pending}
                error={errors.deadline}
                onValueChange={(value) => {
                  setDeadline(`${deadlineYear}-${value}`);
                  edited('deadline');
                }}
              />
              <Select
                label={copy.deadlineYear}
                options={years.map((year) => ({
                  value: String(year),
                  label: String(year),
                }))}
                value={deadlineYear}
                disabled={writes.pending}
                onValueChange={(value) => {
                  setDeadline(`${value}-${deadlineMonth}`);
                  edited('deadline');
                }}
              />
            </div>
          </>
        ) : (
          <Select
            label={copy.months}
            options={Array.from(
              { length: MAX_EMERGENCY_MONTHS },
              (_, index) => ({
                value: String(index + 1),
                label: copy.monthCount(index + 1),
              }),
            )}
            value={String(months)}
            disabled={writes.pending}
            error={errors.months}
            onValueChange={(value) => {
              setMonths(Number(value));
              edited('months');
            }}
          />
        )}

        {goal ? (
          <Select
            label={copy.wallet}
            options={storedWallet ? [walletOption(storedWallet)] : []}
            placeholder="—"
            value={storedWallet?.id ?? null}
            disabled
          />
        ) : (
          <div className="grid grid-cols-2 items-start gap-3">
            <Select
              label={copy.wallet}
              options={[
                { value: NEW_WALLET, label: copy.newWallet },
                ...free.map(walletOption),
              ]}
              value={walletChoice}
              disabled={writes.pending}
              error={errors.walletId}
              onValueChange={(value) => {
                setWalletChoice(value);
                edited('walletId');
              }}
            />
            {walletChoice === NEW_WALLET ? (
              <Input
                label={copy.openingBalance}
                placeholder={copy.amountPlaceholder}
                autoComplete="off"
                aria-describedby={`${hintId}-opening`}
                value={opening.text}
                error={errors['newWallet.openingBalance']}
                onChange={(event) => {
                  opening.setText(event.target.value);
                  edited('newWallet.openingBalance');
                }}
                className="tabular-nums"
              />
            ) : null}
          </div>
        )}

        {!goal && walletChoice === NEW_WALLET ? (
          <>
            <p
              id={`${hintId}-opening`}
              className="-mt-2 text-caption leading-[17px] font-medium text-text-muted"
            >
              {copy.openingHint}
            </p>
            <div className="grid grid-cols-2 items-start gap-3">
              <Input
                label={copy.walletName}
                value={walletName}
                maxLength={100}
                error={errors['newWallet.name']}
                onChange={(event) => {
                  setWalletName(event.target.value);
                  edited('newWallet.name');
                }}
              />
              <Select
                label={copy.walletType}
                options={Object.entries(walletTypes).map(([value, label]) => ({
                  value,
                  label,
                }))}
                value={walletType}
                disabled={writes.pending}
                onValueChange={(value) => setWalletType(value as WalletType)}
              />
            </div>
          </>
        ) : null}

        <div className="flex flex-col gap-3 rounded-[12px] border border-border bg-surface-2 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span
                aria-hidden="true"
                className="text-body font-semibold text-text"
              >
                {copy.auto}
              </span>
              <span className="text-caption leading-[17px] font-medium text-text-muted">
                {copy.autoHint}
              </span>
            </div>
            <Switch
              label={copy.auto}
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
              className="flex-none"
            />
          </div>
          {autoOn ? (
            <>
              <div className="grid grid-cols-2 items-start gap-3">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Input
                    label={copy.autoAmount}
                    placeholder={copy.amountPlaceholder}
                    autoComplete="off"
                    aria-describedby={enough ? `${hintId}-enough` : undefined}
                    value={autoAmount.text}
                    error={errors['auto.amount']}
                    onChange={(event) => {
                      autoAmount.setText(event.target.value);
                      edited('auto.amount');
                    }}
                    className="tabular-nums"
                  />
                  {enough ? (
                    <span
                      id={`${hintId}-enough`}
                      className="text-caption font-medium text-text-muted"
                    >
                      {copy.enough(monthText(deadline))}
                    </span>
                  ) : null}
                </div>
                <Select
                  label={copy.autoDay}
                  options={Array.from(
                    { length: MAX_CONTRIBUTION_DAY },
                    (_, index) => ({
                      value: String(index + 1),
                      label: copy.dayOption(index + 1),
                    }),
                  )}
                  value={String(autoDay)}
                  disabled={writes.pending}
                  onValueChange={(value) => setAutoDay(Number(value))}
                />
              </div>
              <Select
                label={copy.autoWallet}
                placeholder={copy.walletEmpty}
                options={sources.map(walletOption)}
                value={chosenSource || null}
                disabled={writes.pending}
                error={errors['auto.walletId']}
                onValueChange={(value) => {
                  setAutoWallet(value);
                  edited('auto.walletId');
                }}
              />
              {sources.length === 0 ? (
                <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
                  {copy.noSource}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        {formError ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {formError}
          </p>
        ) : null}
      </fieldset>

      {goal ? (
        <div className="flex justify-end">
          <Button
            ref={removeButton}
            variant="danger"
            disabled={writes.pending}
            onClick={() => setConfirming(true)}
            className="max-md:h-11 max-md:w-full"
          >
            {copy.remove}
          </Button>
        </div>
      ) : null}

      <DialogActions divided className={FORM_ACTIONS}>
        <Button variant="secondary" disabled={writes.pending} onClick={onClose}>
          {copy.cancel}
        </Button>
        <Button type="submit" loading={writes.pending}>
          {copy.save}
        </Button>
      </DialogActions>

      {goal ? (
        <Dialog open={confirming} onOpenChange={setConfirming}>
          <DialogContent
            alert
            onCloseAutoFocus={(event) => {
              const target = removeButton.current;
              if (!target?.isConnected || target.disabled) return;
              event.preventDefault();
              target.focus();
            }}
          >
            <DialogIcon>
              <Trash2 />
            </DialogIcon>
            <DialogTitle className="break-words">
              {copy.removeTitle(goal.name)}
            </DialogTitle>
            <DialogDescription>{copy.removeText}</DialogDescription>
            <DialogActions className="max-md:*:h-11">
              <DialogCancel asChild>
                <Button variant="secondary">{copy.cancel}</Button>
              </DialogCancel>
              <Button
                variant="danger-solid"
                disabled={writes.pending}
                onClick={() => void remove()}
              >
                {copy.removeConfirm}
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      ) : null}
    </form>
  );
}
