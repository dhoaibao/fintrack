import * as PopoverPrimitive from '@radix-ui/react-popover';
import { useState } from 'react';
import { cn } from '../lib/cn.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { BottomSheet, type BottomSheetProps } from './bottom-sheet.js';
import { RedesignScope } from './redesign-scope.js';

/** The ground of a list or a menu that floats beside its trigger. */
export const floatingSurface =
  'z-50 rounded-notice border border-border bg-surface text-text shadow-popover outline-hidden dark:border-border-strong dark:bg-surface-2';

export type FloatingLayerProps = BottomSheetProps & {
  /** Of the popover, its width above all. The sheet fills the screen. */
  popoverClassName?: string;
};

/**
 * What a control opens: a popover under its trigger, or a BottomSheet on a
 * phone (ADR-044). Both keep the focus inside and name themselves by the title.
 * A popover starts on its first control rather than on a close button.
 */
export function FloatingLayer({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  popoverClassName,
  ...props
}: FloatingLayerProps) {
  // Held here, so that a layer stays open when the width crosses over.
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = openProp ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };

  const phone = usePhoneViewport();

  if (phone) {
    return <BottomSheet {...props} open={open} onOpenChange={setOpen} />;
  }

  const {
    trigger,
    title,
    children,
    footer,
    onOpenAutoFocus,
    onCloseAutoFocus,
  } = props;

  return (
    // Modal, so that its list also scrolls over an open dialog.
    <PopoverPrimitive.Root modal open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={8}
          aria-label={title}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            floatingSurface,
            'flex max-h-(--radix-popover-content-available-height) flex-col',
            popoverClassName,
          )}
        >
          {/* Inside the content: the portal hands its ref to its own child. */}
          <RedesignScope>
            <div className="min-h-0 overflow-y-auto p-1.5">{children}</div>
            {footer ? (
              <div className="flex shrink-0 gap-2 p-1.5 *:flex-1">{footer}</div>
            ) : null}
          </RedesignScope>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
