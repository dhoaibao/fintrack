import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

// docs/DESIGN.md, "Loading". Size comes from the caller through className.
const skeletonVariants = cva(
  'block animate-skeleton bg-surface-3 motion-reduce:animate-none',
  {
    variants: {
      shape: {
        block: 'rounded-icon',
        circle: 'rounded-full',
        line: 'h-3 rounded-badge',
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
