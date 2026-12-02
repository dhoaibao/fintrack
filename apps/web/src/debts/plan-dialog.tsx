/** The amount paid each month on top of the minimums (ADR-037). */
import type { DebtsView } from '@fintrack/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { AmountField, useAmountText } from '../goals/fields.js';
import { FORM_COPY, NOTICES, PLAN_COPY } from './form-copy.js';
import { FormButtons, FormError, type Save } from './form-parts.js';
import { planWrite } from './queries.js';

export function PlanForm({
  userId,
  workspaceId,
  plan,
  pending,
  save,
  onClose,
}: {
  userId: string;
  workspaceId: string;
  plan: DebtsView['plan'];
  pending: boolean;
  save: Save;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [opened] = useState(plan.extraAmount);
  const extra = useAmountText(opened === 0n ? null : opened);
  // Typing the amount again is a choice, even when it equals what was read.
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setFormError(null);
    const extraAmount = extra.read({ zero: true });
    if (extraAmount === null) {
      setError(PLAN_COPY.error);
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
      NOTICES.extra,
    );
    if (!refusal) return;
    if ('line' in refusal) setFormError(refusal.line);
    else setError(PLAN_COPY.error);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <AmountField
          label={PLAN_COPY.amount}
          text={extra.text}
          error={error}
          onChange={(text) => {
            extra.setText(text);
            setTouched(true);
            setError(undefined);
            setFormError(null);
          }}
        />
        <p className="-mt-2 text-small text-ink-600">{PLAN_COPY.hint}</p>
        <FormError>{formError}</FormError>
      </fieldset>
      <FormButtons
        submit={FORM_COPY.save}
        pending={pending}
        onCancel={onClose}
      />
    </form>
  );
}
