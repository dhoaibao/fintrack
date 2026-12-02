import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { DialogCloseButton, DialogOverlay } from './dialog.js';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

// F05 bottom sheet: C-Feedback.dc.html:91-111. Its top stays 64px down, as in
// S-QuickAdd-Mobile.dc.html:46.
export function SheetContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[calc(100dvh-64px)] w-[min(400px,100%)] flex-col gap-4 overflow-y-auto rounded-t-2xl bg-card px-6 pt-2.5 pb-6 shadow-legacy-overlay outline-hidden',
          className,
        )}
        {...props}
      >
        {/* The handle only marks the sheet; it does not drag. */}
        <span
          aria-hidden="true"
          className="h-[5px] w-10 shrink-0 self-center rounded-full bg-ink-300"
        />
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/** The title row with the close button. */
export function SheetHeader({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-3', className)}
      {...props}
    >
      {children}
      <DialogCloseButton />
    </div>
  );
}

export function SheetTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-h3 font-bold', className)}
      {...props}
    />
  );
}

// The line under the amount: C-Feedback.dc.html:102.
export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-body-sm font-semibold text-ink-500', className)}
      {...props}
    />
  );
}
