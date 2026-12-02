import { Check } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

export type CheckboxProps = Omit<ComponentProps<'input'>, 'type'>;

/**
 * The box of the redesign (docs/DESIGN.md, "Checkbox"). It is the native
 * input, so a label around it and its words names it and toggles it.
 */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <span className={cn('relative inline-flex size-4.5 flex-none', className)}>
      <input
        type="checkbox"
        className="peer size-4.5 cursor-pointer appearance-none rounded-kbd border-[1.5px] border-border-strong outline-hidden checked:border-primary checked:bg-primary focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40"
        {...props}
      />
      <Check
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-on-primary peer-checked:block peer-disabled:opacity-40"
        strokeWidth={3}
      />
    </span>
  );
}
