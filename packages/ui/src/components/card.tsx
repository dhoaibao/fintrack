import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

// Flat cards, no border or shadow (DESIGN.md). Default: C-Controls.dc.html:26;
// hero and income: C-Cards.dc.html:26 and 58.
const cardVariants = cva('', {
  variants: {
    tone: {
      default: 'rounded-xl bg-card text-card-foreground',
      hero: 'rounded-2xl bg-hero text-hero-foreground',
      income: 'rounded-xl bg-success-bg',
    },
    padding: {
      none: '',
      md: 'p-6',
      lg: 'p-7',
    },
  },
  defaultVariants: { tone: 'default', padding: 'md' },
});

export type CardProps = ComponentProps<'div'> &
  VariantProps<typeof cardVariants>;

// The card of the redesign (docs/DESIGN.md, "Cards"). The hero and income
// cards take theirs with the screens that draw them.
const REDESIGN_PADDING = { none: '', md: 'p-5', lg: 'p-5' };

export function Card({ tone, padding, className, ...props }: CardProps) {
  const redesign = useRedesign() && (tone ?? 'default') === 'default';

  return (
    <div
      className={cn(
        redesign
          ? [
              'rounded-card border border-border bg-surface text-text shadow-card',
              REDESIGN_PADDING[padding ?? 'md'],
            ]
          : cardVariants({ tone, padding }),
        className,
      )}
      {...props}
    />
  );
}
