import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Button } from './button.js';
import { RedesignScope } from './redesign-scope.js';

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
 * The sheet of the redesign for a phone (ADR-044). As in ADR-007, its handle
 * does not drag, nothing animates, and its top stays 64px down.
 */
export function BottomSheet({
  trigger,
  title,
  children,
  footer,
  open,
  defaultOpen,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: BottomSheetProps) {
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
          aria-describedby={undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-64px)] flex-col gap-3 rounded-t-sheet border-t border-border bg-surface px-4 pt-2.5 pb-6 text-text shadow-overlay outline-hidden dark:border-border-strong dark:bg-surface-2"
        >
          {/* Inside the content: the portal hands its ref to its own child. */}
          <RedesignScope>
            <span
              aria-hidden="true"
              className="h-1 w-9 shrink-0 self-center rounded-full bg-border-strong"
            />
            <div className="flex shrink-0 items-center justify-between gap-3">
              <DialogPrimitive.Title className="text-[17px] leading-6 font-bold">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label="Đóng"
                  className="size-9 shrink-0"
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
          </RedesignScope>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
