/** The form of a recurring rule, as M-RuleForm draws it (ADR-050). */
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
  DatePicker,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Input,
  MoneyInput,
  SegmentedControl,
  Select,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  ApiRequestError,
  createRecurringRule,
  deleteRecurringRule,
  pauseRecurringRule,
  resumeRecurringRule,
  updateRecurringRule,
} from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import { CategoryForm } from '../transactions/category-form.js';
import {
  CATEGORY_FORM_COPY,
  TRANSACTION_FORM_COPY,
} from '../transactions/copy.js';
import type { RuleDraft } from '../transactions/drafts.js';
import { pickableWallets } from '../lib/wallets.js';
import { WalletForm } from '../wallets/wallet-form.js';
import {
  categoryOption,
  FORM_ACTIONS,
  FormOverlay,
  NOTICE,
  walletOption,
} from '../shell/form-overlay.js';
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
  draftSchedule,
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

const MONTH_DAYS = Array.from({ length: 28 }, (_, index) => String(index + 1));

/** The first message for each field of an API validation error. */
function serverFieldErrors(
  cause: unknown,
  values: ScheduleValues,
  fieldErrors: (typeof FIELD_ERRORS)['vi'],
): FieldErrors {
  if (!(cause instanceof ApiRequestError)) return {};
  if (cause.code !== 'VALIDATION_FAILED') return {};
  const errors: FieldErrors = {};
  for (const detail of cause.details) {
    const path = detail.path[0];
    if (path === 'rrule') {
      // The form builds the rule, so only the end date can still be wrong.
      if (values.endMode === 'onDate') errors.until = fieldErrors.untilEarly;
    } else if (
      path === 'amount' ||
      path === 'title' ||
      path === 'categoryId' ||
      path === 'walletId' ||
      path === 'note' ||
      path === 'startsOn'
    ) {
      errors[path] = fieldErrors[path];
    }
  }
  return errors;
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof ApiRequestError ? cause.userMessage : fallback;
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
  /** What a new rule starts with, when it is made from a transaction. */
  draft?: RuleDraft | null;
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
  const copy = useCopy(FORM_COPY);
  // A write that ends late closes its own opening, never a later one.
  const latest = useRef(openingId);
  useEffect(() => {
    latest.current = openingId;
  }, [openingId]);
  const closeOpening = (id: number) => () => {
    if (latest.current === id) onOpenChange(false);
  };

  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={body.rule ? copy.editTitle : copy.createTitle}
      hint={body.rule ? null : copy.description}
      description={copy.description}
    >
      {open ? (
        <RuleForm key={openingId} {...body} onClose={closeOpening(openingId)} />
      ) : null}
    </FormOverlay>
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
  draft = null,
  ruleName,
  onSaved,
}: Omit<RuleFormSheetProps, 'open' | 'openingId' | 'onOpenChange'> & {
  onClose: () => void;
}) {
  const removeRef = useRef<HTMLButtonElement>(null);
  const categoryFieldId = useId();
  const categoryForm = useCopy(CATEGORY_FORM_COPY);
  const transactionForm = useCopy(TRANSACTION_FORM_COPY);
  const copy = useCopy(FORM_COPY);
  const fieldErrors = useCopy(FIELD_ERRORS);
  const notices = useCopy(NOTICES);
  const kindLabels = useCopy(KIND_LABELS);
  const frequencyLabels = useCopy(FREQUENCY_LABELS);
  const frequencyUnits = useCopy(FREQUENCY_UNITS);
  const language = useLanguage();
  const writes = useRuleWrite(userId, workspaceId);
  const today = getTodayIsoDate(timezone);
  const [initial] = useState(() => (rule ? scheduleFromRule(rule) : null));
  // The fields start from the rule that is edited, or from the draft.
  const start = rule ?? draft;

  const [kind, setKind] = useState<RecurringRuleKind>(start?.kind ?? 'expense');
  const [amount, setAmount] = useState<bigint | null>(start?.amount ?? null);
  const [title, setTitle] = useState(start?.title ?? '');
  const [categoryId, setCategoryId] = useState(start?.categoryId ?? '');
  // An edit keeps the wallet of the rule, also once it is archived. A draft of
  // one that no picker offers is left to choose again.
  const pickable = pickableWallets(wallets, rule?.walletId);
  const [walletId, setWalletId] = useState(
    start?.walletId ?? pickable[0]?.id ?? '',
  );
  const [note, setNote] = useState(start?.note ?? '');
  const [typed, setTyped] = useState(
    () =>
      initial ??
      (draft ? draftSchedule(today, draft.monthDay) : newSchedule(today)),
  );
  // A draft names the day of its transaction, so the start date does not.
  const [monthDayChosen, setMonthDayChosen] = useState(draft !== null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [addingWallet, setAddingWallet] = useState(false);
  const walletFieldId = useId();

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
  const chosenWallet = pickable.some(({ id }) => id === walletId)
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
    const fields = serverFieldErrors(outcome.cause, schedule, fieldErrors);
    if (Object.keys(fields).length > 0) setErrors(fields);
    else setFormError(errorMessage(outcome.cause, copy.saveError));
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
      setErrors({ amount: fieldErrors.amount });
    } else {
      setFormError(copy.saveError);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writes.pending) return;
    setFormError(null);

    const next: FieldErrors = {};
    if (amount === null || amount <= 0n) next.amount = fieldErrors.amount;
    if (trimmedTitle.length > 100) next.title = fieldErrors.title;
    if (!chosenCategory) next.categoryId = fieldErrors.categoryId;
    if (!chosenWallet) next.walletId = fieldErrors.walletId;
    if (trimmedNote.length > 500) next.note = fieldErrors.note;

    // An unchanged schedule is not sent, so its past start date is fine.
    const built = changedSchedule
      ? buildSchedule(schedule, today, language)
      : null;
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
        notices.saved,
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
      notices.created,
    );
  }

  async function act(work: () => Promise<unknown>, notice: string) {
    setFormError(null);
    await finish(await writes.run(work), notice);
  }

  const frequency = schedule.frequency;
  const monthly = frequency === 'MONTHLY';

  // The category form stands beside this one: a submit in it must not bubble
  // into this form, as it would through a child.
  return (
    <>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <fieldset disabled={writes.pending} className="contents">
          <SegmentedControl
            label={copy.kindLabel}
            size="md"
            stretch
            value={kind}
            options={(['expense', 'income'] as const).map((option) => ({
              value: option,
              label: kindLabels[option],
              disabled: writes.pending,
            }))}
            onValueChange={(next) => chooseKind(next as RecurringRuleKind)}
          />

          <MoneyInput
            className="border border-border"
            label={copy.amount}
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
            label={copy.name}
            placeholder={copy.namePlaceholder}
            value={title}
            maxLength={100}
            error={errors.title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearError('title');
            }}
          />

          <div className="grid grid-cols-2 items-start gap-3">
            <Select
              key={kind}
              id={categoryFieldId}
              label={copy.category}
              placeholder={copy.categoryEmpty}
              options={options.map(categoryOption)}
              value={chosenCategory || null}
              disabled={writes.pending}
              error={errors.categoryId}
              onValueChange={(value) => {
                setCategoryId(value);
                clearError('categoryId');
              }}
              action={{
                label: categoryForm.title,
                onSelect: () => setCreatingCategory(true),
              }}
            />
            <Select
              id={walletFieldId}
              label={copy.wallet}
              placeholder={copy.walletEmpty}
              options={pickable.map(walletOption)}
              value={chosenWallet || null}
              disabled={writes.pending}
              error={errors.walletId}
              onValueChange={(value) => {
                setWalletId(value);
                clearError('walletId');
              }}
              action={{
                label: transactionForm.addWallet,
                onSelect: () => setAddingWallet(true),
              }}
            />
            <Select
              label={copy.frequency}
              options={recurrenceFrequencies.map((option) => ({
                value: option,
                label: frequencyLabels[option],
              }))}
              value={frequency}
              disabled={writes.pending}
              onValueChange={(value) =>
                patchSchedule({ frequency: value as RecurrenceFrequency })
              }
            />
            <Input
              label={copy.interval}
              suffix={frequencyUnits[frequency](Number(schedule.interval))}
              inputMode="numeric"
              maxLength={3}
              value={schedule.interval}
              error={errors.interval}
              onChange={(event) =>
                patchSchedule({ interval: event.target.value })
              }
              className="tabular-nums"
            />
            {monthly ? (
              <Select
                label={copy.monthDay}
                placeholder={copy.monthDayEmpty}
                options={[
                  ...MONTH_DAYS.map((day) => ({
                    value: day,
                    label: copy.monthDayOption(day),
                  })),
                  { value: '-1', label: copy.monthDayLast },
                ]}
                value={schedule.monthDay || null}
                disabled={writes.pending}
                error={errors.monthDay}
                onValueChange={(value) => {
                  setMonthDayChosen(true);
                  patchSchedule({ monthDay: value });
                }}
              />
            ) : null}
            <div className={cn(!monthly && 'col-span-2')}>
              <DatePicker
                label={copy.startsOn}
                today={today}
                value={schedule.startsOn || null}
                disabled={writes.pending}
                error={errors.startsOn}
                onValueChange={(value) => patchSchedule({ startsOn: value })}
              />
            </div>
          </div>

          {schedule.startsOn &&
          (frequency === 'WEEKLY' || frequency === 'YEARLY') ? (
            <p className="-mt-2 text-small text-text-muted">
              {frequency === 'WEEKLY'
                ? copy.weeklyHint(weekdayName(schedule.startsOn, language))
                : copy.yearlyHint(dayAndMonth(schedule.startsOn))}
            </p>
          ) : null}

          <div className="grid grid-cols-2 items-start gap-3">
            <div className={cn(schedule.endMode !== 'onDate' && 'col-span-2')}>
              <Select
                label={copy.end}
                options={[
                  { value: 'never', label: copy.endNever },
                  { value: 'onDate', label: copy.endOnDate },
                ]}
                value={schedule.endMode}
                disabled={writes.pending}
                onValueChange={(value) =>
                  patchSchedule({ endMode: value as ScheduleValues['endMode'] })
                }
              />
            </div>
            {schedule.endMode === 'onDate' ? (
              <DatePicker
                label={copy.until}
                today={today}
                value={schedule.until || null}
                disabled={writes.pending}
                error={errors.until}
                onValueChange={(value) => patchSchedule({ until: value })}
              />
            ) : null}
          </div>

          <Input
            label={copy.note}
            placeholder={copy.notePlaceholder}
            value={note}
            maxLength={500}
            error={errors.note}
            onChange={(event) => {
              setNote(event.target.value);
              clearError('note');
            }}
          />

          {rule && changedSchedule ? (
            <p className={cn(NOTICE, 'bg-warning-soft text-warning')}>
              {copy.scheduleWarning}
            </p>
          ) : null}

          {formError ? (
            <p
              role="alert"
              className={cn(NOTICE, 'bg-danger-soft text-danger')}
            >
              {formError}
            </p>
          ) : null}
        </fieldset>

        {rule ? (
          <div className="flex flex-col gap-2.5 border-t border-border pt-3 dark:border-border-strong">
            {rule.status === 'paused' ? (
              <p className="text-small text-text-muted">{copy.resumeHint}</p>
            ) : null}
            {rule.status !== 'ended' && dirty ? (
              // Pausing or resuming would close the form over unsaved changes.
              <p className="text-small text-text-muted">{copy.saveFirst}</p>
            ) : null}
            <div className="flex gap-2 *:flex-1 max-md:*:h-11">
              {rule.status === 'active' ? (
                <Button
                  variant="secondary"
                  disabled={writes.pending || dirty}
                  onClick={() =>
                    void act(
                      () => pauseRecurringRule(workspaceId, rule.id),
                      notices.paused,
                    )
                  }
                >
                  {copy.pause}
                </Button>
              ) : null}
              {rule.status === 'paused' ? (
                <Button
                  variant="secondary"
                  disabled={writes.pending || dirty}
                  onClick={() =>
                    void act(
                      () => resumeRecurringRule(workspaceId, rule.id),
                      notices.resumed,
                    )
                  }
                >
                  {copy.resume}
                </Button>
              ) : null}
              <Button
                ref={removeRef}
                variant="danger"
                disabled={writes.pending}
                onClick={() => setConfirming(true)}
              >
                {copy.remove}
              </Button>
            </div>
            <Dialog open={confirming} onOpenChange={setConfirming}>
              <DialogContent
                alert
                onCloseAutoFocus={(event) => {
                  // The dialog has no trigger of its own to give the focus back.
                  event.preventDefault();
                  removeRef.current?.focus();
                }}
              >
                <DialogIcon>
                  <Trash2 />
                </DialogIcon>
                <DialogTitle className="break-words">
                  {copy.removeTitle(ruleName)}
                </DialogTitle>
                <DialogDescription>{copy.removeText}</DialogDescription>
                <DialogActions className="max-md:*:h-11">
                  <DialogCancel asChild>
                    <Button variant="secondary">{copy.cancel}</Button>
                  </DialogCancel>
                  <Button
                    variant="danger-solid"
                    onClick={() => {
                      setConfirming(false);
                      void act(
                        () => deleteRecurringRule(workspaceId, rule.id),
                        notices.removed,
                      );
                    }}
                  >
                    {copy.removeConfirm}
                  </Button>
                </DialogActions>
              </DialogContent>
            </Dialog>
          </div>
        ) : null}

        <DialogActions divided={!rule} className={FORM_ACTIONS}>
          <Button
            variant="secondary"
            disabled={writes.pending}
            onClick={onClose}
          >
            {copy.cancel}
          </Button>
          <Button type="submit" loading={writes.pending}>
            {rule ? copy.editSubmit : copy.createSubmit}
          </Button>
        </DialogActions>
      </form>
      <WalletForm
        open={addingWallet}
        onOpenChange={setAddingWallet}
        workspaceId={workspaceId}
        returnFocusTo={walletFieldId}
        onCreated={(created) => {
          setWalletId(created.id);
          clearError('walletId');
        }}
      />
      <CategoryForm
        open={creatingCategory}
        onOpenChange={setCreatingCategory}
        returnFocusTo={categoryFieldId}
        workspaceId={workspaceId}
        kind={kind}
        onCreated={(created) => {
          setCategoryId(created.id);
          clearError('categoryId');
        }}
      />
    </>
  );
}

/** The patch as the wire schema reads it: the amount is a string there. */
function wireAmount({ amount, ...rest }: UpdateRecurringRuleInput) {
  return amount === undefined ? rest : { ...rest, amount: amount.toString() };
}
