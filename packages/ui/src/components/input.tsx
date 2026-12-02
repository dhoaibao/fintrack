import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { FieldError } from './field-error.js';
import { useRedesign } from './redesign-scope.js';

export type InputProps = ComponentProps<'input'> & {
  label: ReactNode;
  error?: ReactNode;
  /** Stands at the end of the field and describes it, such as a unit. */
  suffix?: ReactNode;
};

// The field of the redesign (docs/DESIGN.md, "Fields"), shared with the other
// controls that open from a field.
export function redesignLabel(disabled?: boolean) {
  return cn(
    'text-small font-semibold text-text-2',
    disabled && 'text-text-muted',
  );
}

export function redesignField(invalid: boolean) {
  return cn(
    'h-10 w-full rounded-control border border-border bg-surface px-3 text-body text-text caret-primary outline-hidden placeholder:text-text-muted focus:border-primary focus:shadow-halo-field disabled:bg-surface-2 disabled:text-text-muted disabled:opacity-60',
    invalid &&
      'border-danger shadow-halo-error focus:border-danger focus:shadow-halo-error',
  );
}

// F02 "Ô nhập": C-Controls.dc.html:76-87. The canvas shows no hover state.
export function Input({
  label,
  error,
  suffix,
  id,
  disabled,
  className,
  'aria-describedby': describedBy,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const suffixId = `${inputId}-suffix`;
  const invalid = Boolean(error);
  const redesign = useRedesign();
  const input = (
    <input
      id={inputId}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      aria-describedby={
        [describedBy, suffix && suffixId, invalid && errorId]
          .filter(Boolean)
          .join(' ') || undefined
      }
      className={cn(
        redesign
          ? redesignField(invalid)
          : [
              'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 caret-brand-600 outline-hidden placeholder:text-ink-500 focus:border-brand-600 focus:shadow-focus-ring disabled:border-0 disabled:bg-ink-100 disabled:text-ink-500',
              invalid && 'border-danger-solid focus:border-danger-solid',
            ],
        Boolean(suffix) && 'pr-16',
        className,
      )}
      {...props}
    />
  );

  return (
    <div className={cn('flex flex-col', redesign ? 'gap-1.5' : 'gap-2')}>
      <label
        htmlFor={inputId}
        className={
          redesign
            ? redesignLabel(disabled)
            : cn('text-small font-semibold', disabled && 'text-ink-500')
        }
      >
        {label}
      </label>
      {suffix ? (
        <div className="relative">
          {input}
          <span
            id={suffixId}
            className={cn(
              'pointer-events-none absolute inset-y-0 right-3 flex items-center',
              redesign
                ? 'text-small leading-[19px] text-text-muted'
                : 'text-body-sm text-ink-500',
            )}
          >
            {suffix}
          </span>
        </div>
      ) : (
        input
      )}
      {invalid ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
