/** What the three debt forms share. */
import type { DebtsView } from '@fintrack/shared';
import { Button } from '@fintrack/ui';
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

export function FormError({ children }: { children: string | null }) {
  return children ? (
    <p
      role="alert"
      className="rounded-md bg-danger-bg px-3.5 py-2.5 text-small font-medium text-danger-fg"
    >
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
    <div className="flex gap-2.5 pt-1">
      <Button
        variant="secondary"
        size="md"
        disabled={pending}
        onClick={onCancel}
        className="flex-1 font-bold"
      >
        {FORM_COPY.cancel}
      </Button>
      <Button
        type="submit"
        variant="primary"
        size="md"
        loading={pending}
        disabled={disabled}
        className="flex-1 font-bold"
      >
        {submit}
      </Button>
    </div>
  );
}
