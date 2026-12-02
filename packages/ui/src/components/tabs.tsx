import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

export const Tabs = TabsPrimitive.Root;

// F02 track: C-Controls.dc.html:122. The white one is the top bar,
// C-Shell.dc.html:33.
const trackVariants = cva('flex w-max gap-1 rounded-full p-[5px]', {
  variants: { tone: { default: 'bg-ink-bg', card: 'bg-card' } },
  defaultVariants: { tone: 'default' },
});

export type TabsListProps = ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof trackVariants>;

// The pills of the redesign (docs/DESIGN.md, "Tabs"). It has one track.
const redesignTrack =
  'flex w-max gap-1 rounded-full border border-border bg-surface p-1';

export function TabsList({ tone, className, ...props }: TabsListProps) {
  const redesign = useRedesign();

  return (
    // A list that does not fit scrolls, and the round scroll box keeps the ends
    // round while it does. The extra pixel keeps it from cutting the 6px focus
    // ring, 1px wider than the track padding.
    <div className="-m-px w-fit max-w-full overflow-x-auto rounded-full p-px">
      <TabsPrimitive.List
        className={cn(
          redesign ? redesignTrack : trackVariants({ tone }),
          className,
        )}
        {...props}
      />
    </div>
  );
}

export type TabsTriggerProps = ComponentProps<typeof TabsPrimitive.Trigger>;

// C-Controls.dc.html:203. 18px side padding.
export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  const redesign = useRedesign();

  return (
    <TabsPrimitive.Trigger
      className={cn(
        redesign
          ? // 34px on a phone, with a touch area of 44px.
            'inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-3.5 text-small leading-[19px] font-semibold whitespace-nowrap text-text-muted outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40 data-[state=active]:bg-primary-soft data-[state=active]:text-primary max-md:relative max-md:h-8.5 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-1.25 dark:data-[state=active]:text-primary-hover'
          : 'inline-flex h-10 cursor-pointer items-center justify-center rounded-full px-4.5 text-body-sm font-semibold whitespace-nowrap text-ink-600 outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 data-[state=active]:bg-ink-900 data-[state=active]:text-card',
        className,
      )}
      {...props}
    />
  );
}

export type TabsContentProps = ComponentProps<typeof TabsPrimitive.Content>;

export function TabsContent({ className, ...props }: TabsContentProps) {
  const redesign = useRedesign();

  return (
    <TabsPrimitive.Content
      className={cn(
        redesign
          ? 'rounded-card outline-hidden focus-visible:shadow-halo-button'
          : 'rounded-md outline-hidden focus-visible:shadow-focus-ring',
        className,
      )}
      {...props}
    />
  );
}
