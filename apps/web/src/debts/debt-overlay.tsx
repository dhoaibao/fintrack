/** The frame of a debt form: a dialog on a wide screen, a sheet on a phone. */
import {
  Dialog,
  DialogContent,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@fintrack/ui';
import type { ReactNode } from 'react';

export function DebtOverlay({
  open,
  phone,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  phone: boolean;
  title: string;
  description: string;
  /** Asked by Escape, the close button, and a click outside. */
  onClose: () => void;
  children: ReactNode;
}) {
  // A sheet and a dialog are one Radix primitive, so they share these parts.
  const content = (
    <>
      <SheetHeader>
        <SheetTitle className="min-w-0 break-words">{title}</SheetTitle>
      </SheetHeader>
      <SheetDescription className="sr-only">{description}</SheetDescription>
      {children}
    </>
  );
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  return phone ? (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(460px,100%)]">{content}</SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(460px,calc(100%-2rem))] items-stretch gap-4 px-6 pt-5 pb-6 text-left">
        {content}
      </DialogContent>
    </Dialog>
  );
}
