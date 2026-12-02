/** The form that adds, edits, and deletes a debt (ADR-037). */
import {
  debtIconSchema,
  debtKindSchema,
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
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  AmountField,
  readAmount,
  SelectField,
  useAmountText,
  without,
} from '../goals/fields.js';
import { createDebt, deleteDebt, updateDebt } from '../lib/api.js';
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
const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
/** The look a new debt of each kind starts with. */
const KIND_ICONS: Record<DebtKind, DebtIcon> = {
  credit_card: 'card',
  installment: 'vehicle',
  personal: 'gift',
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
  pending: boolean;
  save: Save;
  onClose: () => void;
  /** After a delete: the debt's own screen has nothing left to show. */
  onRemoved: (debtId: string) => Promise<void>;
}

function DaySelect({
  label,
  value,
  empty,
  error,
  onChange,
}: {
  label: string;
  value: string;
  empty: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <SelectField label={label} value={value} error={error} onChange={onChange}>
      <option value="">{empty}</option>
      {DAYS.map((day) => (
        <option key={day} value={day}>
          {day}
        </option>
      ))}
    </SelectField>
  );
}

export function DebtForm({
  workspaceId,
  debts,
  wallets,
  walletsFailed,
  onRetryWallets,
  debt,
  pending,
  save,
  onClose,
  onRemoved,
}: DebtFormProps) {
  // What the form opened with. Only what differs from it is sent, so a read
  // that arrives while the form is open overwrites nothing.
  const [original] = useState(debt);
  const [kind, setKind] = useState<DebtKind>(original?.kind ?? 'credit_card');
  const [pickedIcon, setPickedIcon] = useState<DebtIcon | null>(
    original?.icon ?? null,
  );
  const icon = pickedIcon ?? KIND_ICONS[kind];
  const [name, setName] = useState(original?.name ?? '');
  const [lender, setLender] = useState(original?.lender ?? '');
  const [apr, setApr] = useState(
    original ? aprText(original.aprBps).slice(0, -1) : '',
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

  const taken = new Set(debts.map((each) => each.walletId));
  const free = (wallets ?? []).filter(
    (wallet) => wallet.type === 'credit' && !taken.has(wallet.id),
  );
  // A choice that another debt has taken since falls back to a new wallet.
  const wallet = free.some(({ id }) => id === walletChoice)
    ? walletChoice
    : NEW_WALLET;

  const isCard = kind === 'credit_card';
  const optional = kind === 'personal';

  function edited(field: string) {
    setFormError(null);
    setErrors((previous) => without(previous, field));
  }

  const wrong = (found: Record<string, string>, field: string) => {
    found[field] = FIELD_ERRORS[field]!;
  };

  /** Reads every field of the kind, noting the wrong ones in `found`. */
  function read(found: Record<string, string>) {
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 100) wrong(found, 'name');
    const aprBps = readApr(apr);
    if (aprBps === null) wrong(found, 'aprBps');
    // An empty field is not "nothing owed".
    const owedNow = owed.text.trim() === '' ? null : owed.read({ zero: true });
    if (owedNow === null) wrong(found, 'owed');

    const minimumEmpty = minPayment.text.trim() === '';
    const minimum = minimumEmpty ? null : minPayment.read();
    if (minimum === null && !(optional && minimumEmpty)) {
      wrong(found, 'minPayment');
    }
    const due = dueDay === '' ? null : Number(dueDay);
    if (due === null && !optional) wrong(found, 'dueDay');

    const trimmedLender = lender.trim();
    if (!isCard && ((!trimmedLender && !optional) || lender.length > 100)) {
      wrong(found, 'lender');
    }
    const lent = isCard ? null : principal.read();
    if (!isCard && lent === null) wrong(found, 'principal');
    if (isCard && statementDay === '') wrong(found, 'statementDay');

    return {
      name: trimmedName,
      aprBps: aprBps ?? 0,
      owed: owedNow ?? 0n,
      minPayment: minimum,
      dueDay: due,
      lender: isCard || !trimmedLender ? null : trimmedLender,
      principal: lent,
      statementDay: isCard ? Number(statementDay) : null,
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
    } else {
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
        NOTICES.saved,
      ),
    );
  }

  async function submitNew() {
    const found: Record<string, string> = {};
    const next = read(found);
    const limit = readAmount(creditLimit.text);
    if (isCard && wallet === NEW_WALLET) {
      if (!newWalletNameSchema.safeParse(walletName).success) {
        wrong(found, 'newWallet.name');
      }
      if (limit === null) wrong(found, 'newWallet.creditLimit');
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
    await finish(
      await save(() => createDebt(workspaceId, input), NOTICES.created),
    );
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
      }, NOTICES.removed),
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        {original ? null : (
          <SelectField
            label={FORM_COPY.kind}
            value={kind}
            onChange={(value) => {
              setKind(value as DebtKind);
              setErrors({});
              setFormError(null);
            }}
          >
            {debtKindSchema.options.map((option) => (
              <option key={option} value={option}>
                {KIND_LABELS[option]}
              </option>
            ))}
          </SelectField>
        )}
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
          {debtIconSchema.options.map((option) => {
            const look = DEBT_LOOKS[option];
            const selected = option === icon;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={ICON_LABELS[option]}
                onClick={() => setPickedIcon(option)}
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

        {isCard && !original ? (
          <>
            <SelectField
              label={FORM_COPY.cardWallet}
              value={wallet}
              error={errors.walletId}
              onChange={(value) => {
                setWalletChoice(value);
                edited('walletId');
              }}
            >
              <option value={NEW_WALLET}>{FORM_COPY.newWallet}</option>
              {free.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </SelectField>
            {walletsFailed && !wallets ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-bg px-3.5 py-2.5">
                <p className="text-small font-medium text-warning-fg">
                  {FORM_COPY.walletsError}
                </p>
                <Button
                  variant="secondary"
                  onClick={onRetryWallets}
                  className="h-11 bg-card"
                >
                  {FORM_COPY.retry}
                </Button>
              </div>
            ) : null}
            {wallet === NEW_WALLET ? (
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
                <AmountField
                  label={FORM_COPY.creditLimit}
                  text={creditLimit.text}
                  error={errors['newWallet.creditLimit']}
                  onChange={(text) => {
                    creditLimit.setText(text);
                    edited('newWallet.creditLimit');
                  }}
                />
              </>
            ) : null}
          </>
        ) : null}

        {isCard ? null : (
          <>
            <Input
              label={optional ? FORM_COPY.lenderOptional : FORM_COPY.lender}
              value={lender}
              maxLength={100}
              error={errors.lender}
              onChange={(event) => {
                setLender(event.target.value);
                edited('lender');
              }}
            />
            <AmountField
              label={FORM_COPY.principal}
              text={principal.text}
              error={errors.principal}
              onChange={(text) => {
                principal.setText(text);
                edited('principal');
              }}
            />
          </>
        )}

        <AmountField
          label={FORM_COPY.owed}
          text={owed.text}
          error={errors.owed}
          onChange={(text) => {
            owed.setText(text);
            edited('owed');
          }}
        />
        <p className="-mt-2 text-small text-ink-600">{FORM_COPY.owedHint}</p>
        <Input
          label={FORM_COPY.apr}
          placeholder={FORM_COPY.aprPlaceholder}
          inputMode="decimal"
          autoComplete="off"
          value={apr}
          error={errors.aprBps}
          onChange={(event) => {
            setApr(event.target.value);
            edited('aprBps');
          }}
        />
        <AmountField
          label={optional ? FORM_COPY.minPaymentOptional : FORM_COPY.minPayment}
          text={minPayment.text}
          error={errors.minPayment}
          onChange={(text) => {
            minPayment.setText(text);
            edited('minPayment');
          }}
        />
        <div className={cn('grid gap-3', isCard && 'grid-cols-2')}>
          {isCard ? (
            <DaySelect
              label={FORM_COPY.statementDay}
              value={statementDay}
              empty={FORM_COPY.dayEmpty}
              error={errors.statementDay}
              onChange={(value) => {
                setStatementDay(value);
                edited('statementDay');
              }}
            />
          ) : null}
          <DaySelect
            label={FORM_COPY.dueDay}
            value={dueDay}
            empty={optional ? FORM_COPY.flexible : FORM_COPY.dayEmpty}
            error={errors.dueDay}
            onChange={(value) => {
              setDueDay(value);
              edited('dueDay');
            }}
          />
        </div>
        <FormError>{formError}</FormError>
      </fieldset>

      <FormButtons
        submit={FORM_COPY.save}
        pending={pending}
        onCancel={onClose}
      />

      {original ? (
        <div className="flex flex-col border-t border-ink-200 pt-4">
          <Button
            variant="danger"
            size="md"
            disabled={pending}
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
                {FORM_COPY.removeTitle(original.name)}
              </DialogTitle>
              <DialogDescription>{FORM_COPY.removeText}</DialogDescription>
              <DialogActions>
                <Button variant="danger-solid" onClick={() => void remove()}>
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
