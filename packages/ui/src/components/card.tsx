import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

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

export function Card({ tone, padding, className, ...props }: CardProps) {
  return (
    <div
      className={cn(cardVariants({ tone, padding }), className)}
      {...props}
    />
  );
}
