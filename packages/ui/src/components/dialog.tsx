import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './button.js';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/** Shared with Sheet. */
export function DialogOverlay() {
  return <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim" />;
}

export type DialogContentProps = ComponentProps<
  typeof DialogPrimitive.Content
> & {
  /**
   * A confirmation: it has the alertdialog role, a click outside does not close
   * it, and it opens with focus on its `DialogCancel`.
   */
  alert?: boolean;
};

// F05 confirm dialog: C-Feedback.dc.html:76-83.
export function DialogContent({
  alert = false,
  className,
  onOpenAutoFocus,
  onInteractOutside,
  ...props
}: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(400px,calc(100%-2rem))] flex-col items-center gap-3.5 overflow-y-auto rounded-2xl bg-card px-7 pt-8 pb-6 text-center shadow-legacy-overlay outline-hidden',
          className,
        )}
        {...props}
        role={alert ? 'alertdialog' : 'dialog'}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          if (!alert || event.defaultPrevented) return;
          // Radix would focus the first button, which can be the destructive
          // one, and Enter would then confirm by accident.
          event.preventDefault();
          const panel = event.currentTarget as HTMLElement;
          panel.querySelector<HTMLElement>('[data-dialog-cancel]')?.focus();
          // A missing or disabled cancel takes no focus, which would then stay
          // on the page behind.
          if (!panel.contains(document.activeElement)) panel.focus();
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event);
          if (alert) event.preventDefault();
        }}
      />
    </DialogPrimitive.Portal>
  );
}

export function DialogCancel(
  props: ComponentProps<typeof DialogPrimitive.Close>,
) {
  return <DialogPrimitive.Close data-dialog-cancel="" {...props} />;
}

// The round close button, C-Feedback.dc.html:96, filled as ADR-006 sets out.
export function DialogCloseButton({ className }: { className?: string }) {
  return (
    <DialogPrimitive.Close asChild>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label="Đóng"
        className={cn('shrink-0 max-lg:size-11 [&_svg]:size-4', className)}
      >
        <X aria-hidden="true" strokeWidth={2.4} />
      </Button>
    </DialogPrimitive.Close>
  );
}

export function DialogIcon({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-16 shrink-0 items-center justify-center rounded-full bg-danger-bg text-danger-fg [&_svg]:size-7',
        className,
      )}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      // 22/28: C-Feedback.dc.html:78.
      className={cn(
        'text-[22px] leading-7 font-bold tracking-[-0.02em]',
        className,
      )}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-legacy-body text-ink-600', className)}
      {...props}
    />
  );
}

// Stacked 52px buttons: C-Feedback.dc.html:80-82.
export function DialogActions({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex w-full flex-col gap-2 pt-2.5 *:h-13 *:text-legacy-body *:font-bold',
        className,
      )}
      {...props}
    />
  );
}
