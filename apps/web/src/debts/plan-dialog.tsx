/** The amount paid each month on top of the minimums (ADR-037, ADR-053). */
import type { DebtsView } from '@fintrack/shared';
import { MoneyInput, cn, useCopy, useLanguage } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { getTodayIsoDate } from '../lib/date.js';
import { debtFreeText, debtFreeWith } from './copy.js';
import { FORM_COPY, NOTICES, PLAN_COPY } from './form-copy.js';
import { FormButtons, FormError, type Save } from './form-parts.js';
import { planWrite } from './queries.js';

function Month({
  label,
  month,
  good = false,
}: {
  label: string;
  /** Undefined while the typed amount gives none to count with. */
  month: string | null | undefined;
  good?: boolean;
}) {
  const language = useLanguage();
  const copy = useCopy(PLAN_COPY);
  // A month that cannot be counted says so alone, not "Hết nợ" of it.
  const text =
    month === undefined
      ? '—'
      : month === null
        ? debtFreeText(month, language)
        : copy.debtFree(debtFreeText(month, language));
  return (
    <div className="flex min-w-0 flex-1 flex-col rounded-card border border-border bg-surface p-3.5 shadow-card">
      <dt
        className={cn(
          'text-caption leading-[17px] font-medium',
          good ? 'text-success' : 'text-text-muted',
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          'text-[15px] leading-[21px] font-bold tabular-nums',
          good ? 'text-success' : 'text-text',
        )}
      >
        {text}
      </dd>
    </div>
  );
}

export function PlanForm({
  userId,
  workspaceId,
  timezone,
  view,
  pending,
  save,
  onClose,
}: {
  userId: string;
  workspaceId: string;
  timezone: string;
  view: DebtsView;
  pending: boolean;
  save: Save;
  onClose: () => void;
}) {
  const copy = useCopy(PLAN_COPY);
  const form = useCopy(FORM_COPY);
  const notices = useCopy(NOTICES);
  const queryClient = useQueryClient();
  const [opened] = useState(view.plan.extraAmount);
  // The amount the typed text stands for; an empty field is none, as 0 is.
  const [amount, setAmount] = useState<bigint | null>(
    opened === 0n ? null : opened,
  );
  const [empty, setEmpty] = useState(opened === 0n);
  // Typing the amount again is a choice, even when it equals what was read.
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const extraAmount = empty ? 0n : amount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setFormError(null);
    if (extraAmount === null) {
      setError(copy.error);
      return;
    }
    // An amount nobody touched must not overwrite a newer one. One that was
    // typed goes through planWrite, which reads the server first: it sends
    // nothing when the server already holds it.
    if (!touched && extraAmount === opened) {
      onClose();
      return;
    }
    const refusal = await save(
      planWrite(queryClient, userId, workspaceId, { extraAmount }),
      notices.extra,
    );
    if (!refusal) return;
    if ('line' in refusal) setFormError(refusal.line);
    else setError(copy.error);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <MoneyInput
          className="border border-border"
          label={copy.amount}
          kind="transfer"
          allowZero
          value={amount}
          autoFocus
          disabled={pending}
          error={error}
          hint={copy.hint}
          onValueChange={(next, { text }) => {
            setAmount(next);
            setEmpty(text.trim() === '');
            setTouched(true);
            setError(undefined);
            setFormError(null);
          }}
        />
        <dl className="flex gap-3">
          <Month
            label={copy.now}
            month={view.strategies[view.plan.strategy].debtFreeMonth}
          />
          <Month
            label={copy.then}
            month={
              extraAmount === null
                ? undefined
                : debtFreeWith(view, extraAmount, getTodayIsoDate(timezone))
            }
            good
          />
        </dl>
        {formError ? <FormError>{formError}</FormError> : null}
      </fieldset>
      <FormButtons submit={form.save} pending={pending} onCancel={onClose} />
    </form>
  );
}
