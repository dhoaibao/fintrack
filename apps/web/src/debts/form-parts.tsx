/** What the three debt forms share. */
import type { DebtsView } from '@fintrack/shared';
import { Button, DialogActions, cn } from '@fintrack/ui';
import { FORM_ACTIONS } from '../transactions/transaction-form-sheet.js';
import { FORM_COPY } from './form-copy.js';

/** What a form still has to show after a write that did not go through. */
export type Refusal = { fields: Record<string, string> } | { line: string };

/**
 * Runs the write of a form. Null means the form has nothing left to show: the
 * write went through, or the screen has dealt with what stopped it.
 */
export type Save = (
  work: () => Promise<DebtsView | void>,
  notice: string,
) => Promise<Refusal | null>;

export const NOTICE = 'rounded-control px-3.5 py-2.5 text-small font-medium';

export function FormError({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
      {children}
    </p>
  ) : null;
}

export function FormButtons({
  submit,
  pending,
  disabled = false,
  onCancel,
}: {
  submit: string;
  pending: boolean;
  disabled?: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogActions divided className={FORM_ACTIONS}>
      <Button variant="secondary" disabled={pending} onClick={onCancel}>
        {FORM_COPY.cancel}
      </Button>
      <Button type="submit" loading={pending} disabled={disabled}>
        {submit}
      </Button>
    </DialogActions>
  );
}
