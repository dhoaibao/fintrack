import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { Button } from './button.js';

/**
 * A row of a list in the sheet, at least 52px high. A list that picks a value
 * takes 56px rows.
 */
export const bottomSheetRow =
  'flex min-h-13 w-full items-center gap-3.5 text-[15px] leading-[21px] font-medium text-text';

export type BottomSheetProps = {
  /**
   * The element that opens the sheet and gets the focus back. A sheet that
   * several places open has none, takes `open`, and leaves the focus to
   * `onCloseAutoFocus`.
   */
  trigger?: ReactElement;
  /** Shown at the top; it names the dialog. */
  title: string;
  /**
   * A drawn head in place of the title row: the title stands beside the icon,
   * over the line (ADR-054). The line describes the dialog.
   */
  head?: { icon: ReactNode; line: ReactNode };
  /** The ground of the sheet; a sheet that holds cards stands on `bg`. */
  ground?: 'surface' | 'bg';
  children: ReactNode;
  /** The primary action and its companions, kept at the bottom. */
  footer?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * The close button takes the first focus. To give it to something else,
   * prevent the default and focus that.
   */
  onOpenAutoFocus?: (event: Event) => void;
  /** Prevent the default to keep the focus from going back to the trigger. */
  onCloseAutoFocus?: (event: Event) => void;
};

/**
 * The sheet for a phone (ADR-044). As in ADR-007, its handle
 * does not drag, nothing animates, and its top stays 64px down.
 */
export function BottomSheet({
  trigger,
  title,
  head,
  ground = 'surface',
  children,
  footer,
  open,
  defaultOpen,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: BottomSheetProps) {
  const copy = useCopy(UI_COPY);
  return (
    <DialogPrimitive.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      {trigger ? (
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      ) : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-backdrop" />
        <DialogPrimitive.Content
          // A sheet without a drawn head has nothing that describes it.
          {...(head ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-64px)] flex-col gap-3 rounded-t-sheet border-t border-border px-4 pt-2.5 pb-6 text-text shadow-overlay outline-hidden dark:border-border-strong',
            ground === 'bg' ? 'bg-bg' : 'bg-surface dark:bg-surface-2',
          )}
        >
          <span
            aria-hidden="true"
            className="h-1 w-9 shrink-0 self-center rounded-full bg-border-strong"
          />
          <div className="flex shrink-0 items-center justify-between gap-3">
            {head ? (
              <>
                {head.icon}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <DialogPrimitive.Title className="text-[18px] leading-[26px] font-bold">
                    {title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description asChild>
                    <div className="flex flex-col">{head.line}</div>
                  </DialogPrimitive.Description>
                </div>
              </>
            ) : (
              <DialogPrimitive.Title className="text-[17px] leading-6 font-bold">
                {title}
              </DialogPrimitive.Title>
            )}
            <DialogPrimitive.Close asChild>
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={copy.close}
                className={cn(
                  'shrink-0',
                  // The drawn head has a 32px button, 44px to touch.
                  head
                    ? 'relative size-8 after:absolute after:-inset-1.5'
                    : 'size-9',
                )}
              >
                <X aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {/* The padding keeps a focus halo from being cut off. */}
          <div className="-mx-4 -my-0.75 min-h-0 overflow-y-auto px-4 py-0.75">
            {children}
          </div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 *:flex-1">{footer}</div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
