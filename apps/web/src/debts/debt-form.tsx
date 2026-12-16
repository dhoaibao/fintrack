/** The form that adds, edits, and deletes a debt (ADR-037). */
import {
  debtIconSchema,
  billDueDay,
  debtKindSchema,
  isWalletDebt,
  newWalletNameSchema,
  type CreateDebtInput,
  type Debt,
  type DebtIcon,
  type DebtKind,
  type UpdateDebtInput,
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
  SegmentedControl,
  Select,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { readAmount, useAmountText, without } from '../goals/fields.js';
import { createDebt, deleteDebt, updateDebt } from '../lib/api.js';
import { pickableWallets } from '../lib/wallets.js';
import { walletOption } from '../shell/form-overlay.js';
import { aprText } from './copy.js';
import { FormError, FormButtons, type Save } from './form-parts.js';
import {
  FIELD_ERRORS,
  FORM_COPY,
  ICON_LABELS,
  KIND_LABELS,
  NOTICES,
  readApr,
} from './form-copy.js';
import { DEBT_LOOKS } from './visuals.js';

/** The wallet choice that creates one with the card. */
const NEW_WALLET = 'new';
/** The choice of a loan between people that has no due day. */
const NO_DAY = 'none';
const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
/** The bill days of a Trả sau (ADR-077). */
const BILL_DAYS = [14, 24];

/** The look a new debt of each kind starts with. */
const KIND_ICONS: Record<DebtKind, DebtIcon> = {
  credit_card: 'card',
  installment: 'vehicle',
  personal: 'gift',
  pay_later: 'card',
};

export interface DebtFormProps {
  workspaceId: string;
  /** The live debts, whose wallets no other card may take. */
  debts: readonly Debt[];
  /** Undefined while they load, or after their read failed. */
  wallets: readonly Wallet[] | undefined;
  walletsFailed: boolean;
  onRetryWallets: () => void;
  /** The debt that is edited; null for a new one. */
  debt: Debt | null;
  /** The kind a new debt starts as. */
  initialKind?: DebtKind;
  pending: boolean;
  save: Save;
  onClose: () => void;
  /** After a delete: the debt's own screen has nothing left to show. */
  onRemoved: (debtId: string) => Promise<void>;
  /** After a new Trả sau is saved: its schedule is asked for next (ADR-076). */
  onCreatedPayLater?: (debtId: string) => void;
}

function DaySelect({
  label,
  value,
  flexible,
  disabled,
  error,
  onChange,
}: {
  label: string;
  value: string;
  /** Whether no day is a choice. */
  flexible: boolean;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const copy = useCopy(FORM_COPY);
  const days = DAYS.map((day) => ({
    value: String(day),
    label: copy.dayOption(day),
  }));
  return (
    <Select
      label={label}
      placeholder={copy.dayEmpty}
      options={
        flexible ? [{ value: NO_DAY, label: copy.flexible }, ...days] : days
      }
      value={value || (flexible ? NO_DAY : null)}
      disabled={disabled}
      error={error}
      onValueChange={(next) => onChange(next === NO_DAY ? '' : next)}
    />
  );
}

/** An amount typed as text, with the ₫ at its end. */
function Amount({
  label,
  text,
  error,
  describedBy,
  onChange,
}: {
  label: string;
  text: string;
  error?: string;
  describedBy?: string;
  onChange: (text: string) => void;
}) {
  const copy = useCopy(FORM_COPY);
  return (
    <Input
      label={label}
      suffix="₫"
      placeholder={copy.amountPlaceholder}
      inputMode="text"
      autoComplete="off"
      aria-describedby={describedBy}
      value={text}
      error={error}
      onChange={(event) => onChange(event.target.value)}
      className="tabular-nums"
    />
  );
}

export function DebtForm({
  workspaceId,
  debts,
  wallets,
  walletsFailed,
  onRetryWallets,
  debt,
  initialKind,
  pending,
  save,
  onClose,
  onRemoved,
  onCreatedPayLater,
}: DebtFormProps) {
  const language = useLanguage();
  const copy = useCopy(FORM_COPY);
  const kindLabels = useCopy(KIND_LABELS);
  const iconLabels = useCopy(ICON_LABELS);
  const notices = useCopy(NOTICES);
  const fieldErrors: Record<string, string> = FIELD_ERRORS[language];
  // What the form opened with. Only what differs from it is sent, so a read
  // that arrives while the form is open overwrites nothing.
  const [original] = useState(debt);
  const [kind, setKind] = useState<DebtKind>(
    original?.kind ?? initialKind ?? 'credit_card',
  );
  const [pickedIcon, setPickedIcon] = useState<DebtIcon | null>(
    original?.icon ?? null,
  );
  const icon = pickedIcon ?? KIND_ICONS[kind];
  const [name, setName] = useState(original?.name ?? '');
  const [lender, setLender] = useState(original?.lender ?? '');
  const [apr, setApr] = useState(
    original
      ? aprText(original.aprBps).slice(0, -1)
      : initialKind === 'pay_later'
        ? '0'
        : '',
  );
  // The 0 a Trả sau prefills is the form's, not the owner's: it goes when the
  // kind changes, so a card or a loan is never saved at 0% untyped.
  const [aprFilled, setAprFilled] = useState(
    !original && initialKind === 'pay_later',
  );
  const owed = useAmountText(original?.owed ?? null);
  const principal = useAmountText(original?.principal ?? null);
  const minPayment = useAmountText(original?.minPayment ?? null);
  const creditLimit = useAmountText(null);
  const [statementDay, setStatementDay] = useState(
    String(original?.statementDay ?? ''),
  );
  const [dueDay, setDueDay] = useState(String(original?.dueDay ?? ''));
  const [walletChoice, setWalletChoice] = useState(NEW_WALLET);
  const [walletName, setWalletName] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // What asked for the removal, which gets the focus back if it is called off.
  const removeButton = useRef<HTMLButtonElement>(null);
  const hintId = useId();

  const taken = new Set(debts.map((each) => each.walletId));
  const free = pickableWallets(wallets ?? []).filter(
    (wallet) => wallet.type === 'credit' && !taken.has(wallet.id),
  );
  // A choice that another debt has taken since falls back to a new wallet.
  const wallet = free.some(({ id }) => id === walletChoice)
    ? walletChoice
    : NEW_WALLET;

  const isCard = kind === 'credit_card';
  const isLater = kind === 'pay_later';
  // A card and a Trả sau keep their debt on a wallet, with no lender or
  // principal (ADR-076).
  const onWallet = isWalletDebt(kind);
  // Their minimum and due day may be left out.
  const optional = kind === 'personal' || isLater;
  // A Trả sau's bill day sets its due day (ADR-077).
  const billDay =
    isLater && (statementDay === '14' || statementDay === '24')
      ? (Number(statementDay) as 14 | 24)
      : null;
  const shownDueDay = billDay ? String(billDueDay(billDay)) : dueDay;

  function edited(field: string) {
    setFormError(null);
    setErrors((previous) => without(previous, field));
  }

  const wrong = (found: Record<string, string>, field: string) => {
    found[field] = fieldErrors[field]!;
  };

  /** Reads every field of the kind, noting the wrong ones in `found`. */
  function read(found: Record<string, string>) {
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 100) wrong(found, 'name');
    const aprBps = readApr(apr);
    if (aprBps === null) wrong(found, 'aprBps');
    // An empty field is not "nothing owed", except on a new Trả sau, whose
    // schedule then says what is owed (ADR-099). Emptying a stored figure
    // stays an error.
    const owedEmpty = owed.text.trim() === '';
    const owedNow = !owedEmpty
      ? owed.read({ zero: true })
      : isLater && !original
        ? 0n
        : null;
    if (owedNow === null) wrong(found, 'owed');

    const minimumEmpty = minPayment.text.trim() === '';
    const minimum = minimumEmpty ? null : minPayment.read();
    if (minimum === null && !(optional && minimumEmpty)) {
      wrong(found, 'minPayment');
    }
    const due = billDay
      ? billDueDay(billDay)
      : dueDay === ''
        ? null
        : Number(dueDay);
    if (due === null && !optional) wrong(found, 'dueDay');

    const trimmedLender = lender.trim();
    if (!onWallet && ((!trimmedLender && !optional) || lender.length > 100)) {
      wrong(found, 'lender');
    }
    const lent = onWallet ? null : principal.read();
    if (!onWallet && lent === null) wrong(found, 'principal');
    if (isCard && statementDay === '') wrong(found, 'statementDay');

    return {
      name: trimmedName,
      aprBps: aprBps ?? 0,
      owed: owedNow ?? 0n,
      minPayment: minimum,
      dueDay: due,
      lender: onWallet || !trimmedLender ? null : trimmedLender,
      principal: lent,
      statementDay: isCard ? Number(statementDay) : billDay,
    };
  }

  async function finish(outcome: Awaited<ReturnType<Save>>) {
    if (!outcome) return;
    if ('fields' in outcome) setErrors(outcome.fields);
    else setFormError(outcome.line);
  }

  async function submitChanges(stored: Debt) {
    const found: Record<string, string> = {};
    const next = read(found);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const patch: UpdateDebtInput = {};
    if (next.name !== stored.name) patch.name = next.name;
    if (icon !== stored.icon) patch.icon = icon;
    if (next.aprBps !== stored.aprBps) patch.aprBps = next.aprBps;
    if (next.owed !== stored.owed) patch.owed = next.owed;
    if (next.minPayment !== stored.minPayment) {
      patch.minPayment = next.minPayment;
    }
    if (next.dueDay !== stored.dueDay) patch.dueDay = next.dueDay;
    if (isCard) {
      if (next.statementDay !== stored.statementDay) {
        patch.statementDay = next.statementDay!;
      }
    } else if (isLater) {
      if (next.statementDay !== stored.statementDay) {
        patch.statementDay = next.statementDay;
      }
    } else if (!onWallet) {
      if (next.lender !== stored.lender) patch.lender = next.lender;
      if (next.principal !== stored.principal) {
        patch.principal = next.principal!;
      }
    }
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    await finish(
      await save(
        () => updateDebt(workspaceId, stored.id, patch),
        notices.saved,
      ),
    );
  }

  async function submitNew() {
    const found: Record<string, string> = {};
    const next = read(found);
    const limit = readAmount(creditLimit.text);
    if (onWallet && wallet === NEW_WALLET) {
      if (!newWalletNameSchema.safeParse(walletName).success) {
        wrong(found, 'newWallet.name');
      }
      if (isCard && limit === null) wrong(found, 'newWallet.creditLimit');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const shared = {
      name: next.name,
      icon,
      aprBps: next.aprBps,
      owed: next.owed,
    };
    let input: CreateDebtInput;
    if (kind === 'credit_card') {
      input = {
        ...shared,
        kind,
        minPayment: next.minPayment!,
        statementDay: next.statementDay!,
        dueDay: next.dueDay!,
        ...(wallet === NEW_WALLET
          ? { newWallet: { name: walletName.trim(), creditLimit: limit! } }
          : { walletId: wallet }),
      };
    } else if (kind === 'pay_later') {
      input = {
        ...shared,
        kind,
        ...(next.minPayment !== null && { minPayment: next.minPayment }),
        ...(billDay !== null
          ? { statementDay: billDay }
          : next.dueDay !== null && { dueDay: next.dueDay }),
        ...(wallet === NEW_WALLET
          ? { newWallet: { name: walletName.trim() } }
          : { walletId: wallet }),
      };
    } else if (kind === 'installment') {
      input = {
        ...shared,
        kind,
        lender: next.lender!,
        principal: next.principal!,
        minPayment: next.minPayment!,
        dueDay: next.dueDay!,
      };
    } else {
      input = {
        ...shared,
        kind,
        principal: next.principal!,
        ...(next.lender !== null && { lender: next.lender }),
        ...(next.minPayment !== null && { minPayment: next.minPayment }),
        ...(next.dueDay !== null && { dueDay: next.dueDay }),
      };
    }
    // The new debt is the one the answer holds that was not there before.
    const before = new Set(debts.map((each) => each.id));
    const created: { id: string | null } = { id: null };
    const outcome = await save(async () => {
      const view = await createDebt(workspaceId, input);
      created.id =
        view.debts.find((each) => !before.has(each.id) && each.kind === kind)
          ?.id ?? null;
      return view;
    }, notices.created);
    await finish(outcome);
    if (!outcome && created.id !== null && isLater) {
      onCreatedPayLater?.(created.id);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setFormError(null);
    void (original ? submitChanges(original) : submitNew());
  }

  async function remove() {
    setConfirming(false);
    await finish(
      await save(async () => {
        await deleteDebt(workspaceId, original!.id);
        // Leave before the debts are read again, or this screen would say for
        // a moment that its debt cannot be found.
        await onRemoved(original!.id);
      }, notices.removed),
    );
  }

  const lenderField = (
    <Input
      label={optional ? copy.lenderOptional : copy.lender}
      value={lender}
      maxLength={100}
      error={errors.lender}
      onChange={(event) => {
        setLender(event.target.value);
        edited('lender');
      }}
    />
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        {original ? null : (
          <SegmentedControl
            label={copy.kind}
            size="md"
            stretch
            value={kind}
            options={debtKindSchema.options.map((option) => ({
              value: option,
              label: kindLabels[option],
              disabled: pending,
            }))}
            onValueChange={(value) => {
              setKind(value as DebtKind);
              // A Trả sau usually charges no interest.
              if (value === 'pay_later' && apr.trim() === '') {
                setApr('0');
                setAprFilled(true);
              } else if (value !== 'pay_later' && aprFilled) {
                setApr('');
                setAprFilled(false);
              }
              // A card's statement day is not a bill day, nor the reverse.
              setStatementDay('');
              setErrors({});
              setFormError(null);
            }}
          />
        )}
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
            {debtIconSchema.options.map((option) => {
              const look = DEBT_LOOKS[option];
              const selected = option === icon;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={iconLabels[option]}
                  onClick={() => setPickedIcon(option)}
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

        {onWallet && !original ? (
          <>
            <div
              className={cn(
                'grid items-start gap-3',
                isCard ? 'grid-cols-2' : 'grid-cols-1',
              )}
            >
              <Select
                label={isLater ? copy.laterWallet : copy.cardWallet}
                options={[
                  {
                    value: NEW_WALLET,
                    label: isLater ? copy.newLaterWallet : copy.newWallet,
                  },
                  ...free.map(walletOption),
                ]}
                value={wallet}
                disabled={pending}
                error={errors.walletId}
                onValueChange={(value) => {
                  setWalletChoice(value);
                  edited('walletId');
                }}
              />
              {isCard && wallet === NEW_WALLET ? (
                <Amount
                  label={copy.creditLimit}
                  text={creditLimit.text}
                  error={errors['newWallet.creditLimit']}
                  onChange={(text) => {
                    creditLimit.setText(text);
                    edited('newWallet.creditLimit');
                  }}
                />
              ) : null}
            </div>
            {walletsFailed && !wallets ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-small text-text-2">
                  {copy.walletsError}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={onRetryWallets}
                  className="max-md:h-11"
                >
                  {copy.retry}
                </Button>
              </div>
            ) : null}
            {wallet === NEW_WALLET ? (
              <Input
                label={isLater ? copy.laterWalletName : copy.walletName}
                value={walletName}
                maxLength={100}
                error={errors['newWallet.name']}
                onChange={(event) => {
                  setWalletName(event.target.value);
                  edited('newWallet.name');
                }}
              />
            ) : null}
          </>
        ) : null}

        {onWallet ? null : (
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-3">
            {lenderField}
            <Amount
              label={copy.principal}
              text={principal.text}
              error={errors.principal}
              onChange={(text) => {
                principal.setText(text);
                edited('principal');
              }}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Amount
            label={isLater && !original ? copy.owedOptional : copy.owed}
            describedBy={`${hintId}-owed`}
            text={owed.text}
            error={errors.owed}
            onChange={(text) => {
              owed.setText(text);
              edited('owed');
            }}
          />
          <p
            id={`${hintId}-owed`}
            className="text-caption leading-[17px] font-medium text-text-muted"
          >
            {isLater && !original ? copy.owedLaterHint : copy.owedHint}
          </p>
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          <Input
            label={copy.apr}
            placeholder={copy.aprPlaceholder}
            inputMode="decimal"
            autoComplete="off"
            value={apr}
            error={errors.aprBps}
            onChange={(event) => {
              setApr(event.target.value);
              setAprFilled(false);
              edited('aprBps');
            }}
            className="tabular-nums"
          />
          <Amount
            label={optional ? copy.minPaymentOptional : copy.minPayment}
            text={minPayment.text}
            error={errors.minPayment}
            onChange={(text) => {
              minPayment.setText(text);
              edited('minPayment');
            }}
          />
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          {isCard ? (
            <DaySelect
              label={copy.statementDay}
              value={statementDay}
              flexible={false}
              disabled={pending}
              error={errors.statementDay}
              onChange={(value) => {
                setStatementDay(value);
                edited('statementDay');
              }}
            />
          ) : null}
          {isLater ? (
            <Select
              label={copy.billDay}
              options={[
                { value: NO_DAY, label: copy.noBillDay },
                ...BILL_DAYS.map((day) => ({
                  value: String(day),
                  label: copy.dayOption(day),
                })),
              ]}
              value={statementDay || NO_DAY}
              disabled={pending}
              error={errors.statementDay}
              onValueChange={(next) => {
                setStatementDay(next === NO_DAY ? '' : next);
                edited('statementDay');
                edited('dueDay');
              }}
            />
          ) : null}
          <div className="flex flex-col gap-1.5">
            <DaySelect
              label={copy.dueDay}
              value={shownDueDay}
              flexible={optional}
              disabled={pending || billDay !== null}
              error={errors.dueDay}
              onChange={(value) => {
                setDueDay(value);
                edited('dueDay');
              }}
            />
            {billDay !== null ? (
              <p className="text-caption leading-[17px] font-medium text-text-muted">
                {copy.dueFromBill}
              </p>
            ) : null}
          </div>
        </div>
        {formError ? <FormError>{formError}</FormError> : null}
      </fieldset>

      {original ? (
        <div className="flex justify-end">
          <Button
            ref={removeButton}
            variant="danger"
            disabled={pending}
            onClick={() => setConfirming(true)}
            className="max-md:h-11 max-md:w-full"
          >
            {copy.remove}
          </Button>
        </div>
      ) : null}

      <FormButtons submit={copy.save} pending={pending} onCancel={onClose} />

      {original ? (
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
              {copy.removeTitle(original.name)}
            </DialogTitle>
            <DialogDescription>{copy.removeText}</DialogDescription>
            <DialogActions className="max-md:*:h-11">
              <DialogCancel asChild>
                <Button variant="secondary">{copy.cancel}</Button>
              </DialogCancel>
              <Button variant="danger-solid" onClick={() => void remove()}>
                {copy.removeConfirm}
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      ) : null}
    </form>
  );
}
