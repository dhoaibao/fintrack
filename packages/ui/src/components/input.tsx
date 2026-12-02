import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { FieldError } from './field-error.js';

export type InputProps = ComponentProps<'input'> & {
  label: ReactNode;
  error?: ReactNode;
};

// F02 "Ô nhập": C-Controls.dc.html:76-87. The canvas shows no hover state.
export function Input({
  label,
  error,
  id,
  disabled,
  className,
  'aria-describedby': describedBy,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const invalid = Boolean(error);

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={inputId}
        className={cn('text-small font-semibold', disabled && 'text-ink-500')}
      >
        {label}
      </label>
      <input
        id={inputId}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [describedBy, invalid && errorId].filter(Boolean).join(' ') ||
          undefined
        }
        className={cn(
          'h-12 w-full rounded-md border-2 border-input bg-card px-4 text-legacy-body font-medium text-ink-900 caret-brand-600 outline-hidden placeholder:text-ink-500 focus:border-brand-600 focus:shadow-focus-ring disabled:border-0 disabled:bg-ink-100 disabled:text-ink-500',
          invalid && 'border-danger-solid focus:border-danger-solid',
          className,
        )}
        {...props}
      />
      {invalid ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
