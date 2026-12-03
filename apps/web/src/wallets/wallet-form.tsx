/** The form of a wallet, to add one or to edit it (ADR-065). */
import {
  editableWalletTypeSchema,
  MAX_VND_AMOUNT,
  newWalletNameSchema,
  walletColorSchema,
  walletLast4Schema,
  type EditableWalletType,
  type UpdateWalletInput,
  type Wallet,
  type WalletColor,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  cn,
  DialogActions,
  Input,
  MoneyInput,
  SegmentedControl,
  Switch,
} from '@fintrack/ui';
import { Archive } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  useCreateWalletMutation,
  useUpdateWalletMutation,
} from '../lib/workspace.js';
import { WALLET_TYPE_LABELS } from '../overview/copy.js';
import { TYPE_COLORS, walletLook } from '../overview/visuals.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from '../shell/form-overlay.js';
import {
  ARCHIVE_COPY,
  COLOR_LABELS,
  lastDigits,
  WALLET_FORM_COPY,
} from './copy.js';
import { WalletTile } from './wallet-tile.js';

const groupLabel = 'text-small leading-[19px] font-semibold text-text-2';

const TYPE_OPTIONS = (['bank', 'ewallet', 'cash', 'savings'] as const).map(
  (type) => ({ value: type, label: WALLET_TYPE_LABELS[type] }),
);

export function WalletForm({
  open,
  onOpenChange,
  workspaceId,
  wallet,
  onCreated,
  returnFocusTo,
  onArchive,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  /** Left out to add one. */
  wallet?: Wallet;
  onCreated?: (wallet: Wallet) => void;
  /** The id of the field of the picker that asked, which gets the focus back. */
  returnFocusTo?: string;
  /** An edit on a phone offers the archive of its wallet (ADR-066). */
  onArchive?: (wallet: Wallet) => void;
}) {
  // Without a field to name, the focus goes back to what opened the form.
  const opener = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement;
  }, [open]);

  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={wallet ? WALLET_FORM_COPY.editTitle : WALLET_FORM_COPY.addTitle}
      hint={wallet ? null : WALLET_FORM_COPY.addHint}
      description={
        wallet ? WALLET_FORM_COPY.editDescription : WALLET_FORM_COPY.addHint
      }
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const target = returnFocusTo
          ? document.getElementById(returnFocusTo)
          : opener.current;
        if (target instanceof HTMLElement) target.focus();
      }}
    >
      {open ? (
        <WalletFields
          key={wallet?.id ?? 'new'}
          workspaceId={workspaceId}
          wallet={wallet}
          onClose={() => onOpenChange(false)}
          onCreated={onCreated}
          onArchive={onArchive}
        />
      ) : null}
    </FormOverlay>
  );
}

function WalletFields({
  workspaceId,
  wallet,
  onClose,
  onCreated,
  onArchive,
}: {
  workspaceId: string;
  wallet?: Wallet;
  onClose: () => void;
  onCreated?: (wallet: Wallet) => void;
  onArchive?: (wallet: Wallet) => void;
}) {
  // What the form opened on: a read in between must not count as an edit.
  const [stored] = useState(wallet);
  const create = useCreateWalletMutation(workspaceId);
  const update = useUpdateWalletMutation(workspaceId);
  const [type, setType] = useState(stored?.type ?? 'bank');
  const [name, setName] = useState(stored?.name ?? '');
  const [digits, setDigits] = useState(stored?.last4 ?? '');
  const [opening, setOpening] = useState<bigint | null>(null);
  const [openingUnread, setOpeningUnread] = useState(false);
  // An edit sets the balance of a wallet that is not a card; its field starts
  // empty for a balance that no entry can state (ADR-067).
  const adjustable = stored !== undefined && stored.type !== 'credit';
  const startBalance =
    adjustable && stored.balance >= 0n && stored.balance <= MAX_VND_AMOUNT
      ? stored.balance
      : null;
  const [balance, setBalance] = useState<bigint | null>(startBalance);
  const [balanceUnread, setBalanceUnread] = useState(false);
  // Null while no swatch is picked: the wallet then follows its type.
  const [color, setColor] = useState<WalletColor | null>(stored?.color ?? null);
  const [counted, setCounted] = useState(stored?.includeInNetWorth ?? true);
  const [errors, setErrors] = useState<{
    name?: string;
    digits?: string;
    opening?: string;
    balance?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  // A write that ends after the form was closed picks and closes nothing.
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const pending = create.isPending || update.isPending;
  const cash = type === 'cash';
  const trimmed = name.trim();
  const shownColor = color ?? TYPE_COLORS[type];
  const preview = {
    name: trimmed || WALLET_FORM_COPY.unnamed,
    type,
    color: shownColor,
  };

  function check() {
    const next: typeof errors = {};
    // A stored name is checked only once it is changed.
    if (trimmed !== stored?.name) {
      if (!trimmed) next.name = WALLET_FORM_COPY.nameEmpty;
      else if (trimmed.length > 100) next.name = WALLET_FORM_COPY.nameLong;
      else if (!newWalletNameSchema.safeParse(trimmed).success) {
        next.name = WALLET_FORM_COPY.nameComma;
      }
    }
    if (!cash && digits && !walletLast4Schema.safeParse(digits).success) {
      next.digits = WALLET_FORM_COPY.digitsWrong;
    }
    if (openingUnread) next.opening = WALLET_FORM_COPY.openingWrong;
    if (balanceUnread) next.balance = WALLET_FORM_COPY.balanceWrong;
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function changesTo(from: Wallet): UpdateWalletInput {
    const changes: UpdateWalletInput = {};
    if (trimmed !== from.name) changes.name = trimmed;
    if (from.type !== 'credit' && type !== from.type) {
      changes.type = type as EditableWalletType;
    }
    if (color !== from.color) changes.color = color;
    // The API clears the digits of a wallet made cash by itself.
    if (!cash && (digits || null) !== from.last4) {
      changes.last4 = digits || null;
    }
    if (counted !== from.includeInNetWorth) changes.includeInNetWorth = counted;
    // Sent only when changed: a balance that was read before another write
    // must not take that write back. An empty field leaves the balance.
    if (balance !== null && balance !== startBalance) changes.balance = balance;
    return changes;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // A form over another form must not submit the one under it.
    event.stopPropagation();
    setFormError(null);
    if (!check()) return;
    try {
      if (stored) {
        const input = changesTo(stored);
        if (Object.keys(input).length > 0) {
          await update.mutateAsync({ walletId: stored.id, input });
        }
        if (shown.current) onClose();
        return;
      }
      const created = await create.mutateAsync({
        type,
        name: trimmed,
        openingBalance: opening ?? 0n,
        ...(color ? { color } : {}),
        ...(!cash && digits ? { last4: digits } : {}),
        includeInNetWorth: counted,
      });
      if (!shown.current) return;
      onCreated?.(created);
      onClose();
    } catch (cause) {
      setFormError(
        cause instanceof ApiRequestError
          ? cause.userMessage
          : WALLET_FORM_COPY.failed,
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        {stored?.type === 'credit' ? (
          <Input
            label={WALLET_FORM_COPY.type}
            value={WALLET_TYPE_LABELS.credit}
            readOnly
            disabled
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <span aria-hidden="true" className={groupLabel}>
              {WALLET_FORM_COPY.type}
            </span>
            <SegmentedControl
              label={WALLET_FORM_COPY.type}
              options={TYPE_OPTIONS}
              value={type}
              size="md"
              stretch
              onValueChange={(value) => {
                setType(editableWalletTypeSchema.parse(value));
                setErrors((previous) => ({ ...previous, digits: undefined }));
              }}
            />
          </div>
        )}

        <div className={cn('grid items-start gap-3', !cash && 'grid-cols-2')}>
          <Input
            label={WALLET_FORM_COPY.name}
            placeholder={WALLET_FORM_COPY.namePlaceholder}
            autoComplete="off"
            value={name}
            maxLength={100}
            error={errors.name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((previous) => ({ ...previous, name: undefined }));
            }}
          />
          {cash ? null : (
            <Input
              label={WALLET_FORM_COPY.digits}
              placeholder={WALLET_FORM_COPY.digitsPlaceholder}
              autoComplete="off"
              inputMode="numeric"
              maxLength={4}
              value={digits}
              error={errors.digits}
              onChange={(event) => {
                setDigits(event.target.value.trim());
                setErrors((previous) => ({ ...previous, digits: undefined }));
              }}
              className="tabular-nums"
            />
          )}
        </div>

        {stored ? null : (
          <MoneyInput
            className="border border-border"
            label={WALLET_FORM_COPY.opening}
            kind="transfer"
            allowZero
            value={opening}
            disabled={pending}
            hint={WALLET_FORM_COPY.openingHint}
            error={errors.opening}
            onValueChange={(next, detail) => {
              setOpening(next);
              setOpeningUnread(detail.status === 'invalid');
              setErrors((previous) => ({ ...previous, opening: undefined }));
            }}
          />
        )}

        {adjustable ? (
          <MoneyInput
            className="border border-border"
            label={WALLET_FORM_COPY.balance}
            kind="transfer"
            allowZero
            value={balance}
            disabled={pending}
            hint={WALLET_FORM_COPY.balanceHint}
            error={errors.balance}
            onValueChange={(next, detail) => {
              setBalance(next);
              setBalanceUnread(detail.status === 'invalid');
              setErrors((previous) => ({ ...previous, balance: undefined }));
            }}
          />
        ) : null}

        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className={groupLabel}>
            {WALLET_FORM_COPY.color}
          </span>
          <div
            role="radiogroup"
            aria-label={WALLET_FORM_COPY.color}
            className="flex flex-wrap gap-2.5"
          >
            {walletColorSchema.options.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={option === shownColor}
                aria-label={COLOR_LABELS[option]}
                onClick={() => setColor(option)}
                className={cn(
                  // The area of a finger is 44px around the 32px swatch.
                  'relative size-8 cursor-pointer rounded-icon outline-hidden after:absolute after:-inset-1.5 focus-visible:shadow-halo-button',
                  walletLook({ type, color: option }).fill,
                  option === shownColor &&
                    'ring-2 ring-primary ring-offset-2 ring-offset-surface dark:ring-offset-surface-2',
                )}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span aria-hidden="true" className="text-body font-semibold">
              {WALLET_FORM_COPY.counted}
            </span>
            <span className="text-caption leading-[17px] font-medium text-text-muted">
              {WALLET_FORM_COPY.countedHint}
            </span>
          </div>
          <Switch
            label={WALLET_FORM_COPY.counted}
            checked={counted}
            disabled={pending}
            onChange={setCounted}
            className="flex-none"
          />
        </div>

        <div className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3 dark:bg-surface-3">
          <WalletTile wallet={preview} size="sm" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold text-text">
              {preview.name}
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {WALLET_TYPE_LABELS[type]}
              {!cash && walletLast4Schema.safeParse(digits).success
                ? ` · ${lastDigits(digits)}`
                : ''}
            </span>
          </span>
          <AmountText
            amount={stored ? (balance ?? stored.balance) : (opening ?? 0n)}
            className="text-body font-bold"
          />
        </div>

        {formError ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {formError}
          </p>
        ) : null}

        {stored && onArchive ? (
          <Button
            type="button"
            variant="secondary"
            className="w-full max-md:h-11"
            onClick={() => {
              onClose();
              onArchive(stored);
            }}
          >
            <Archive aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {ARCHIVE_COPY.action}
          </Button>
        ) : null}

        <DialogActions className={FORM_ACTIONS}>
          <Button type="button" variant="secondary" onClick={onClose}>
            {WALLET_FORM_COPY.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            {stored ? WALLET_FORM_COPY.save : WALLET_FORM_COPY.add}
          </Button>
        </DialogActions>
      </fieldset>
    </form>
  );
}
