import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

// F05 loading state: C-Feedback.dc.html:132-136 and 149. Size comes from the
// caller through className.
const skeletonVariants = cva(
  'block animate-skeleton bg-ink-200 motion-reduce:animate-none',
  {
    variants: {
      shape: {
        block: 'rounded-lg',
        circle: 'rounded-full',
        line: 'h-3 rounded-full',
      },
    },
    defaultVariants: { shape: 'block' },
  },
);

export type SkeletonProps = ComponentProps<'span'> &
  VariantProps<typeof skeletonVariants>;

export function Skeleton({ shape, className, ...props }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(skeletonVariants({ shape }), className)}
      {...props}
    />
  );
}
