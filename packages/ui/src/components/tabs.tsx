import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

export const Tabs = TabsPrimitive.Root;

// F02 track: C-Controls.dc.html:122. The white one is the top bar,
// C-Shell.dc.html:33.
const trackVariants = cva('flex w-max gap-1 rounded-full p-[5px]', {
  variants: { tone: { default: 'bg-ink-bg', card: 'bg-card' } },
  defaultVariants: { tone: 'default' },
});

export type TabsListProps = ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof trackVariants>;

export function TabsList({ tone, className, ...props }: TabsListProps) {
  return (
    // A list that does not fit scrolls, and the round scroll box keeps the ends
    // round while it does. The extra pixel keeps it from cutting the 6px focus
    // ring, 1px wider than the track padding.
    <div className="-m-px w-fit max-w-full overflow-x-auto rounded-full p-px">
      <TabsPrimitive.List
        className={cn(trackVariants({ tone }), className)}
        {...props}
      />
    </div>
  );
}

export type TabsTriggerProps = ComponentProps<typeof TabsPrimitive.Trigger>;

// C-Controls.dc.html:203. 18px side padding.
export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex h-10 cursor-pointer items-center justify-center rounded-full px-4.5 text-body-sm font-semibold whitespace-nowrap text-ink-600 outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 data-[state=active]:bg-ink-900 data-[state=active]:text-card',
        className,
      )}
      {...props}
    />
  );
}

export type TabsContentProps = ComponentProps<typeof TabsPrimitive.Content>;

export function TabsContent({ className, ...props }: TabsContentProps) {
  return (
    <TabsPrimitive.Content
      className={cn(
        'rounded-md outline-hidden focus-visible:shadow-focus-ring',
        className,
      )}
      {...props}
    />
  );
}
