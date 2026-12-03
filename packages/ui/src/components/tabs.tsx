import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

export const Tabs = TabsPrimitive.Root;

export type TabsListProps = ComponentProps<typeof TabsPrimitive.List>;

// The pills of docs/DESIGN.md, "Tabs".
export function TabsList({ className, ...props }: TabsListProps) {
  return (
    // A list that does not fit scrolls, and the round scroll box keeps the ends
    // round while it does. The extra pixel keeps it from cutting the focus halo.
    <div className="-m-px w-fit max-w-full overflow-x-auto rounded-full p-px">
      <TabsPrimitive.List
        className={cn(
          'flex w-max gap-1 rounded-full border border-border bg-surface p-1',
          className,
        )}
        {...props}
      />
    </div>
  );
}

export type TabsTriggerProps = ComponentProps<typeof TabsPrimitive.Trigger>;

export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        // 34px on a phone, with a touch area of 44px.
        'inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-3.5 text-small leading-[19px] font-semibold whitespace-nowrap text-text-muted outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 data-[state=active]:bg-primary-soft data-[state=active]:text-primary max-md:relative max-md:h-8.5 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-1.25 dark:data-[state=active]:text-primary-hover',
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
        'rounded-card outline-hidden focus-visible:shadow-halo-button',
        className,
      )}
      {...props}
    />
  );
}
