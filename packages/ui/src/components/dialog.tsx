import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { Button } from './button.js';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

function DialogOverlay() {
  return <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-backdrop" />;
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

// docs/DESIGN.md, "Dialogs": 420px, and 24px from the sides of a phone.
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
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(420px,calc(100%-3rem))] flex-col gap-4 overflow-y-auto rounded-card border border-border bg-surface p-6 text-left text-text shadow-overlay outline-hidden dark:border-border-strong dark:bg-surface-2',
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

export function DialogCloseButton({ className }: { className?: string }) {
  const copy = useCopy(UI_COPY);
  return (
    <DialogPrimitive.Close asChild>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label={copy.close}
        className={cn(
          // 32px, and 44px to touch on a phone.
          'shrink-0 max-md:relative max-md:after:absolute max-md:after:-inset-1.75 [&_svg]:size-4',
          className,
        )}
      >
        <X aria-hidden="true" strokeWidth={2} />
      </Button>
    </DialogPrimitive.Close>
  );
}

export type DialogIconProps = ComponentProps<'span'> & {
  tone?: 'danger' | 'neutral';
};

export function DialogIcon({
  tone = 'danger',
  className,
  ...props
}: DialogIconProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-[12px] [&_svg]:size-5',
        tone === 'danger'
          ? 'bg-danger-soft text-danger'
          : // In Dark the dialog itself is surface-2.
            'bg-surface-2 text-text-2 dark:bg-surface-3',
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
      className={cn('text-[18px] leading-[26px] font-bold', className)}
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
      // 6px under the title, against the 16px between other parts.
      className={cn('-mt-2.5 text-body leading-[21px] text-text-2', className)}
      {...props}
    />
  );
}

export type DialogActionsProps = ComponentProps<'div'> & {
  /** Draws the line over the actions of a form. */
  divided?: boolean;
};

// A row at the right, in the order given: the way out first.
export function DialogActions({
  divided = false,
  className,
  ...props
}: DialogActionsProps) {
  return (
    <div
      className={cn(
        'mt-1 flex w-full justify-end gap-2 *:h-9.5',
        divided && 'border-t border-border pt-4',
        divided && 'dark:border-border-strong',
        className,
      )}
      {...props}
    />
  );
}
