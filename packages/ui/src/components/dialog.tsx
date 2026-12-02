import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './button.js';
import { useRedesign } from './redesign-scope.js';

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
  const redesign = useRedesign();

  return (
    <DialogPrimitive.Portal>
      {redesign ? (
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-backdrop" />
      ) : (
        <DialogOverlay />
      )}
      <DialogPrimitive.Content
        className={cn(
          redesign
            ? // The dialog of the redesign (docs/DESIGN.md, "Dialogs"): 420px,
              // and 24px from the sides of a phone.
              'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(420px,calc(100%-3rem))] flex-col gap-4 overflow-y-auto rounded-card border border-border bg-surface p-6 text-left text-text shadow-overlay outline-hidden dark:border-border-strong dark:bg-surface-2'
            : 'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(400px,calc(100%-2rem))] flex-col items-center gap-3.5 overflow-y-auto rounded-2xl bg-card px-7 pt-8 pb-6 text-center shadow-legacy-overlay outline-hidden',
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
  const redesign = useRedesign();

  return (
    <DialogPrimitive.Close asChild>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label="Đóng"
        className={cn(
          'shrink-0 [&_svg]:size-4',
          // 32px in the redesign, and 44px to touch on a phone.
          redesign
            ? 'max-md:relative max-md:after:absolute max-md:after:-inset-1.75'
            : 'max-lg:size-11',
          className,
        )}
      >
        <X aria-hidden="true" strokeWidth={redesign ? 2 : 2.4} />
      </Button>
    </DialogPrimitive.Close>
  );
}

export type DialogIconProps = ComponentProps<'span'> & {
  /** Only the redesign draws a neutral icon. */
  tone?: 'danger' | 'neutral';
};

export function DialogIcon({
  tone = 'danger',
  className,
  ...props
}: DialogIconProps) {
  const redesign = useRedesign();

  return (
    <span
      aria-hidden="true"
      className={cn(
        redesign
          ? [
              'flex size-11 shrink-0 items-center justify-center rounded-[12px] [&_svg]:size-5',
              tone === 'danger'
                ? 'bg-danger-soft text-danger'
                : // In Dark the dialog itself is surface-2.
                  'bg-surface-2 text-text-2 dark:bg-surface-3',
            ]
          : 'flex size-16 shrink-0 items-center justify-center rounded-full bg-danger-bg text-danger-fg [&_svg]:size-7',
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
  const redesign = useRedesign();

  return (
    <DialogPrimitive.Title
      // 22/28: C-Feedback.dc.html:78.
      className={cn(
        redesign
          ? 'text-[18px] leading-[26px] font-bold'
          : 'text-[22px] leading-7 font-bold tracking-[-0.02em]',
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
  const redesign = useRedesign();

  return (
    <DialogPrimitive.Description
      className={cn(
        redesign
          ? // 6px under the title, against the 16px between other parts.
            '-mt-2.5 text-body leading-[21px] text-text-2'
          : 'text-legacy-body text-ink-600',
        className,
      )}
      {...props}
    />
  );
}

export type DialogActionsProps = ComponentProps<'div'> & {
  /** Only the redesign draws the line over the actions of a form. */
  divided?: boolean;
};

// Stacked 52px buttons: C-Feedback.dc.html:80-82. The redesign sets them in a
// row at the right, in the order they are given: the way out first.
export function DialogActions({
  divided = false,
  className,
  ...props
}: DialogActionsProps) {
  const redesign = useRedesign();

  return (
    <div
      className={cn(
        redesign
          ? [
              'mt-1 flex w-full justify-end gap-2 *:h-9.5',
              divided && 'border-t border-border pt-4',
              divided && 'dark:border-border-strong',
            ]
          : 'flex w-full flex-col gap-2 pt-2.5 *:h-13 *:text-legacy-body *:font-bold',
        className,
      )}
      {...props}
    />
  );
}
