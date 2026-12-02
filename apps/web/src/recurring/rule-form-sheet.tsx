/** The form of a recurring rule, as ADR-035 draws it. */
import {
  createRecurringRuleInputSchema,
  recurrenceFrequencies,
  updateRecurringRuleInputSchema,
  type Category,
  type RecurrenceFrequency,
  type RecurringRule,
  type RecurringRuleKind,
  type UpdateRecurringRuleInput,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  ApiRequestError,
  createRecurringRule,
  deleteRecurringRule,
  pauseRecurringRule,
  resumeRecurringRule,
  updateRecurringRule,
} from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import {
  FIELD_ERRORS,
  FORM_COPY,
  FREQUENCY_LABELS,
  FREQUENCY_UNITS,
  KIND_LABELS,
  NOTICES,
} from './copy.js';
import { useRuleWrite, type RuleWriteOutcome } from './queries.js';
import {
  buildSchedule,
  dayAndMonth,
  defaultMonthDay,
  effectiveStartsOn,
  newSchedule,
  scheduleChanged,
  scheduleFromRule,
  weekdayName,
  type ScheduleValues,
} from './schedule.js';

type Field =
  | 'amount'
  | 'title'
  | 'categoryId'
  | 'walletId'
  | 'note'
  | 'interval'
  | 'monthDay'
  | 'startsOn'
  | 'until';
type FieldErrors = Partial<Record<Field, string>>;

const CONTROL_CLASS =
  'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring';

const MONTH_DAYS = Array.from({ length: 28 }, (_, index) => String(index + 1));

/** The first message for each field of an API validation error. */
function serverFieldErrors(
  cause: unknown,
  values: ScheduleValues,
): FieldErrors {
  if (!(cause instanceof ApiRequestError)) return {};
  if (cause.code !== 'VALIDATION_FAILED') return {};
  const errors: FieldErrors = {};
  for (const detail of cause.details) {
    const path = detail.path[0];
    if (path === 'rrule') {
      // The form builds the rule, so only the end date can still be wrong.
      if (values.endMode === 'onDate') errors.until = FIELD_ERRORS.untilEarly;
    } else if (
      path === 'amount' ||
      path === 'title' ||
      path === 'categoryId' ||
      path === 'walletId' ||
      path === 'note' ||
      path === 'startsOn'
    ) {
      errors[path] = FIELD_ERRORS[path];
    }
  }
  return errors;
}

function errorMessage(cause: unknown): string {
  return cause instanceof ApiRequestError
    ? cause.userMessage
    : FORM_COPY.saveError;
}

export interface RuleFormSheetProps {
  open: boolean;
  /** Changes with every opening, so that nothing typed is kept. */
  openingId: number;
  onOpenChange: (open: boolean) => void;
  userId: string;
  workspaceId: string;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  /** The rule that is edited; null for a new one. */
  rule: RecurringRule | null;
  /** The name the delete dialog uses for the rule. */
  ruleName: string;
  onSaved: (notice: string) => void;
}

export function RuleFormSheet({
  open,
  openingId,
  onOpenChange,
  ...body
}: RuleFormSheetProps) {
  // A write that ends late closes its own opening, never a later one.
  const latest = useRef(openingId);
  useEffect(() => {
    latest.current = openingId;
  }, [openingId]);
  const closeOpening = (id: number) => () => {
    if (latest.current === id) onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(460px,100%)]">
        <SheetHeader>
          <SheetTitle>
            {body.rule ? FORM_COPY.editTitle : FORM_COPY.createTitle}
          </SheetTitle>
        </SheetHeader>
        <SheetDescription className="sr-only">
          {FORM_COPY.description}
        </SheetDescription>
        {open ? (
          <RuleForm
            key={openingId}
            {...body}
            onClose={closeOpening(openingId)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function SelectField({
  label,
  value,
  error,
  onChange,
  children,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-small font-semibold">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(CONTROL_CLASS, error && 'border-danger-solid')}
      >
        {children}
      </select>
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-small font-medium text-danger-fg"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RuleForm({
  onClose,
  userId,
  workspaceId,
  timezone,
  wallets,
  categories,
  rule,
  ruleName,
  onSaved,
}: Omit<RuleFormSheetProps, 'open' | 'openingId' | 'onOpenChange'> & {
  onClose: () => void;
}) {
  const intervalId = useId();
  const writes = useRuleWrite(userId, workspaceId);
  const today = getTodayIsoDate(timezone);
  const [initial] = useState(() => (rule ? scheduleFromRule(rule) : null));

  const [kind, setKind] = useState<RecurringRuleKind>(rule?.kind ?? 'expense');
  const [amount, setAmount] = useState<bigint | null>(rule?.amount ?? null);
  const [title, setTitle] = useState(rule?.title ?? '');
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '');
  const [walletId, setWalletId] = useState(
    rule?.walletId ?? wallets[0]?.id ?? '',
  );
  const [note, setNote] = useState(rule?.note ?? '');
  const [typed, setTyped] = useState(() => initial ?? newSchedule(today));
  const [monthDayChosen, setMonthDayChosen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // A stored monthly day stays; otherwise the day follows the start date until
  // the user picks one.
  const keepsMonthDay =
    monthDayChosen || rule?.rrule.startsWith('FREQ=MONTHLY') === true;
  const startsOn = effectiveStartsOn(initial, typed, today);
  const schedule: ScheduleValues = {
    ...typed,
    startsOn,
    monthDay: keepsMonthDay ? typed.monthDay : defaultMonthDay(startsOn),
  };
  const changedSchedule =
    initial === null || scheduleChanged(initial, schedule);

  const options = categories.filter((category) => category.kind === kind);
  // A category that no longer fits shows as unchosen, so it gets picked again.
  const chosenCategory = options.some(({ id }) => id === categoryId)
    ? categoryId
    : '';
  const chosenWallet = wallets.some(({ id }) => id === walletId)
    ? walletId
    : '';

  const trimmedTitle = title.trim();
  const trimmedNote = note.trim();
  const dirty =
    rule !== null &&
    (kind !== rule.kind ||
      amount !== rule.amount ||
      trimmedTitle !== (rule.title ?? '') ||
      categoryId !== rule.categoryId ||
      walletId !== rule.walletId ||
      trimmedNote !== (rule.note ?? '') ||
      changedSchedule);

  function clearError(...fields: Field[]) {
    setFormError(null);
    setErrors((previous) => {
      const next = { ...previous };
      for (const field of fields) delete next[field];
      return next;
    });
  }

  function patchSchedule(patch: Partial<ScheduleValues>) {
    setTyped((previous) => ({ ...previous, ...patch }));
    clearError('interval', 'monthDay', 'startsOn', 'until');
  }

  function chooseKind(next: RecurringRuleKind) {
    setKind(next);
    clearError('categoryId');
  }

  async function finish(outcome: RuleWriteOutcome, notice: string) {
    if (outcome.ok) {
      onClose();
      onSaved(notice);
      return;
    }
    const fields = serverFieldErrors(outcome.cause, schedule);
    if (Object.keys(fields).length > 0) setErrors(fields);
    else setFormError(errorMessage(outcome.cause));
  }

  function changes(from: RecurringRule, rrule: string | null) {
    const patch: UpdateRecurringRuleInput = {};
    if (kind !== from.kind) patch.kind = kind;
    if (amount !== null && amount !== from.amount) patch.amount = amount;
    if (chosenCategory !== from.categoryId) patch.categoryId = chosenCategory;
    if (chosenWallet !== from.walletId) patch.walletId = chosenWallet;
    if (trimmedTitle !== (from.title ?? '')) {
      patch.title = trimmedTitle || null;
    }
    if (trimmedNote !== (from.note ?? '')) patch.note = trimmedNote || null;
    if (rrule !== null) {
      patch.rrule = rrule;
      patch.startsOn = schedule.startsOn;
    }
    return patch;
  }

  /** The schema also holds the money cap, which the form's checks do not. */
  function refuse(issues: readonly { path: readonly PropertyKey[] }[]) {
    if (issues.some((issue) => issue.path[0] === 'amount')) {
      setErrors({ amount: FIELD_ERRORS.amount });
    } else {
      setFormError(FORM_COPY.saveError);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writes.pending) return;
    setFormError(null);

    const next: FieldErrors = {};
    if (amount === null || amount <= 0n) next.amount = FIELD_ERRORS.amount;
    if (trimmedTitle.length > 100) next.title = FIELD_ERRORS.title;
    if (!chosenCategory) next.categoryId = FIELD_ERRORS.categoryId;
    if (!chosenWallet) next.walletId = FIELD_ERRORS.walletId;
    if (trimmedNote.length > 500) next.note = FIELD_ERRORS.note;

    // An unchanged schedule is not sent, so its past start date is fine.
    const built = changedSchedule ? buildSchedule(schedule, today) : null;
    if (built && !built.ok) Object.assign(next, built.errors);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const rrule = built?.ok ? built.rrule : null;

    if (rule) {
      const patch = changes(rule, rrule);
      if (Object.keys(patch).length === 0) {
        onClose();
        return;
      }
      const parsed = updateRecurringRuleInputSchema.safeParse(
        wireAmount(patch),
      );
      if (!parsed.success) {
        refuse(parsed.error.issues);
        return;
      }
      await finish(
        await writes.run(() =>
          updateRecurringRule(workspaceId, rule.id, parsed.data),
        ),
        NOTICES.saved,
      );
      return;
    }

    const parsed = createRecurringRuleInputSchema.safeParse({
      kind,
      amount: amount!.toString(),
      walletId: chosenWallet,
      categoryId: chosenCategory,
      ...(trimmedTitle && { title: trimmedTitle }),
      ...(trimmedNote && { note: trimmedNote }),
      rrule,
      startsOn: schedule.startsOn,
    });
    if (!parsed.success) {
      refuse(parsed.error.issues);
      return;
    }
    await finish(
      await writes.run(() => createRecurringRule(workspaceId, parsed.data)),
      NOTICES.created,
    );
  }

  async function act(work: () => Promise<unknown>, notice: string) {
    setFormError(null);
    await finish(await writes.run(work), notice);
  }

  const frequency = schedule.frequency;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={writes.pending} className="contents">
        <div
          role="radiogroup"
          aria-label={FORM_COPY.kindLabel}
          className="grid grid-cols-2 gap-1 rounded-full bg-ink-100 p-1"
        >
          {(['expense', 'income'] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={kind === option}
              onClick={() => chooseKind(option)}
              className={cn(
                'h-11 cursor-pointer rounded-full text-body-sm font-semibold transition-colors outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-60 lg:h-10',
                kind === option
                  ? 'bg-ink-900 text-card'
                  : 'text-ink-600 hover:text-ink-900',
              )}
            >
              {KIND_LABELS[option]}
            </button>
          ))}
        </div>

        <MoneyInput
          label={FORM_COPY.amount}
          kind={kind}
          value={amount}
          disabled={writes.pending}
          error={errors.amount}
          onValueChange={(next) => {
            setAmount(next);
            clearError('amount');
          }}
        />

        <Input
          label={FORM_COPY.name}
          placeholder={FORM_COPY.namePlaceholder}
          value={title}
          maxLength={100}
          error={errors.title}
          onChange={(event) => {
            setTitle(event.target.value);
            clearError('title');
          }}
        />

        <SelectField
          label={FORM_COPY.category}
          value={chosenCategory}
          error={errors.categoryId}
          onChange={(value) => {
            setCategoryId(value);
            clearError('categoryId');
          }}
        >
          <option value="">{FORM_COPY.categoryEmpty}</option>
          {options.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          label={FORM_COPY.wallet}
          value={chosenWallet}
          error={errors.walletId}
          onChange={(value) => {
            setWalletId(value);
            clearError('walletId');
          }}
        >
          <option value="">{FORM_COPY.walletEmpty}</option>
          {wallets.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          label={FORM_COPY.frequency}
          value={frequency}
          onChange={(value) =>
            patchSchedule({ frequency: value as RecurrenceFrequency })
          }
        >
          {recurrenceFrequencies.map((option) => (
            <option key={option} value={option}>
              {FREQUENCY_LABELS[option]}
            </option>
          ))}
        </SelectField>

        <div className="flex flex-col gap-2">
          <label htmlFor={intervalId} className="text-small font-semibold">
            {FORM_COPY.interval}
          </label>
          <div className="flex items-center gap-3">
            <input
              id={intervalId}
              inputMode="numeric"
              maxLength={3}
              value={schedule.interval}
              aria-invalid={Boolean(errors.interval) || undefined}
              aria-describedby={`${intervalId}-unit`}
              onChange={(event) =>
                patchSchedule({ interval: event.target.value })
              }
              className={cn(
                CONTROL_CLASS,
                'w-24 tabular-nums',
                errors.interval && 'border-danger-solid',
              )}
            />
            <span
              id={`${intervalId}-unit`}
              className="text-legacy-body font-medium text-ink-700"
            >
              {FREQUENCY_UNITS[frequency]}
            </span>
          </div>
          {errors.interval ? (
            <p role="alert" className="text-small font-medium text-danger-fg">
              {errors.interval}
            </p>
          ) : null}
        </div>

        {frequency === 'MONTHLY' ? (
          <SelectField
            label={FORM_COPY.monthDay}
            value={schedule.monthDay}
            error={errors.monthDay}
            onChange={(value) => {
              setMonthDayChosen(true);
              patchSchedule({ monthDay: value });
            }}
          >
            <option value="">{FORM_COPY.monthDayEmpty}</option>
            {MONTH_DAYS.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
            <option value="-1">{FORM_COPY.monthDayLast}</option>
          </SelectField>
        ) : null}

        <Input
          label={FORM_COPY.startsOn}
          type="date"
          value={schedule.startsOn}
          error={errors.startsOn}
          onChange={(event) => patchSchedule({ startsOn: event.target.value })}
        />

        {schedule.startsOn &&
        (frequency === 'WEEKLY' || frequency === 'YEARLY') ? (
          <p className="-mt-2 text-small text-ink-600">
            {frequency === 'WEEKLY'
              ? FORM_COPY.weeklyHint(weekdayName(schedule.startsOn))
              : FORM_COPY.yearlyHint(dayAndMonth(schedule.startsOn))}
          </p>
        ) : null}

        <SelectField
          label={FORM_COPY.end}
          value={schedule.endMode}
          onChange={(value) =>
            patchSchedule({ endMode: value as ScheduleValues['endMode'] })
          }
        >
          <option value="never">{FORM_COPY.endNever}</option>
          <option value="onDate">{FORM_COPY.endOnDate}</option>
        </SelectField>

        {schedule.endMode === 'onDate' ? (
          <Input
            label={FORM_COPY.until}
            type="date"
            value={schedule.until}
            error={errors.until}
            onChange={(event) => patchSchedule({ until: event.target.value })}
          />
        ) : null}

        <Input
          label={FORM_COPY.note}
          value={note}
          maxLength={500}
          error={errors.note}
          onChange={(event) => {
            setNote(event.target.value);
            clearError('note');
          }}
        />

        {rule && changedSchedule ? (
          <p className="rounded-md bg-warning-bg px-3.5 py-2.5 text-small font-medium text-warning-fg">
            {FORM_COPY.scheduleWarning}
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
          className="flex-1 font-bold"
        >
          {rule ? FORM_COPY.editSubmit : FORM_COPY.createSubmit}
        </Button>
      </div>

      {rule ? (
        <div className="flex flex-col gap-2.5 border-t border-ink-200 pt-4">
          {rule.status === 'paused' ? (
            <p className="text-small text-ink-600">{FORM_COPY.resumeHint}</p>
          ) : null}
          {rule.status !== 'ended' && dirty ? (
            // Pausing or resuming would close the form over unsaved changes.
            <p className="text-small text-ink-600">{FORM_COPY.saveFirst}</p>
          ) : null}
          <div className="flex gap-2.5">
            {rule.status === 'active' ? (
              <Button
                variant="secondary"
                size="md"
                disabled={writes.pending || dirty}
                onClick={() =>
                  void act(
                    () => pauseRecurringRule(workspaceId, rule.id),
                    NOTICES.paused,
                  )
                }
                className="flex-1 font-bold"
              >
                {FORM_COPY.pause}
              </Button>
            ) : null}
            {rule.status === 'paused' ? (
              <Button
                variant="soft"
                size="md"
                disabled={writes.pending || dirty}
                onClick={() =>
                  void act(
                    () => resumeRecurringRule(workspaceId, rule.id),
                    NOTICES.resumed,
                  )
                }
                className="flex-1 font-bold"
              >
                {FORM_COPY.resume}
              </Button>
            ) : null}
            <Button
              variant="danger"
              size="md"
              disabled={writes.pending}
              onClick={() => setConfirming(true)}
              className="flex-1 font-bold"
            >
              {FORM_COPY.remove}
            </Button>
          </div>
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogContent alert>
              <DialogIcon>
                <Trash2 />
              </DialogIcon>
              <DialogTitle className="break-words">
                {FORM_COPY.removeTitle(ruleName)}
              </DialogTitle>
              <DialogDescription>{FORM_COPY.removeText}</DialogDescription>
              <DialogActions>
                <Button
                  variant="danger-solid"
                  onClick={() => {
                    setConfirming(false);
                    void act(
                      () => deleteRecurringRule(workspaceId, rule.id),
                      NOTICES.removed,
                    );
                  }}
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

/** The patch as the wire schema reads it: the amount is a string there. */
function wireAmount({ amount, ...rest }: UpdateRecurringRuleInput) {
  return amount === undefined ? rest : { ...rest, amount: amount.toString() };
}
