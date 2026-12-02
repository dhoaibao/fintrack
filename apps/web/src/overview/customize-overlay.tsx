/** "Tùy chỉnh": a dialog on a wide screen, a sheet on a phone (ADR-039). */
import {
  Button,
  Dialog,
  DialogContent,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@fintrack/ui';
import { Switch } from '../ai-providers/switch.js';
import { BLOCK_LABELS, OVERVIEW_COPY } from './copy.js';
import { OVERVIEW_BLOCKS, type OverviewBlock } from './layout-store.js';

export function CustomizeOverlay({
  open,
  phone,
  isShown,
  onChange,
  onClose,
}: {
  open: boolean;
  phone: boolean;
  isShown: (block: OverviewBlock) => boolean;
  onChange: (block: OverviewBlock, shown: boolean) => void;
  onClose: () => void;
}) {
  // A sheet and a dialog are one Radix primitive, so they share these parts.
  const content = (
    <>
      <SheetHeader>
        <SheetTitle>{OVERVIEW_COPY.customizeTitle}</SheetTitle>
      </SheetHeader>
      <SheetDescription className="text-body-sm text-ink-600">
        {OVERVIEW_COPY.customizeText}
      </SheetDescription>
      <ul className="flex flex-col divide-y-2 divide-ink-100">
        {OVERVIEW_BLOCKS.map((block) => (
          <li key={block}>
            <Switch
              checked={isShown(block)}
              onChange={(shown) => onChange(block, shown)}
              className="min-h-13 w-full flex-row-reverse justify-between text-legacy-body"
            >
              {BLOCK_LABELS[block]}
            </Switch>
          </li>
        ))}
      </ul>
      <Button variant="primary" size="md" onClick={onClose} className="h-11">
        {OVERVIEW_COPY.customizeDone}
      </Button>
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
