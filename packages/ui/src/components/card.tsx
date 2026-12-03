import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

const PADDING = { none: '', md: 'p-5', lg: 'p-5' };

export type CardProps = ComponentProps<'div'> & {
  padding?: keyof typeof PADDING;
};

// docs/DESIGN.md, "Cards".
export function Card({ padding = 'md', className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface text-text shadow-card',
        PADDING[padding],
        className,
      )}
      {...props}
    />
  );
}
