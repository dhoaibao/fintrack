/** "Tùy chỉnh": a dialog from 768px, a sheet on a phone (ADR-048). */
import {
  BottomSheet,
  Button,
  Dialog,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Switch,
} from '@fintrack/ui';
import {
  ArrowLeftRight,
  CalendarDays,
  ChartPie,
  LayoutGrid,
  Sparkle,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { BLOCK_LABELS, OVERVIEW_COPY } from './copy.js';
import type { OverviewBlock } from './layout-store.js';

/** In the order of the board, which is not that of the store. */
const ROWS: readonly { block: OverviewBlock; Icon: LucideIcon }[] = [
  { block: 'jars', Icon: ChartPie },
  { block: 'transactions', Icon: ArrowLeftRight },
  { block: 'suggestion', Icon: Sparkle },
  { block: 'categories', Icon: LayoutGrid },
  { block: 'goals', Icon: Target },
  { block: 'upcoming', Icon: CalendarDays },
];

function Choices({
  isShown,
  onChange,
}: {
  isShown: (block: OverviewBlock) => boolean;
  onChange: (block: OverviewBlock, shown: boolean) => void;
}) {
  return (
    <ul className="flex flex-col">
      {ROWS.map(({ block, Icon }) => (
        <li key={block} className="border-t border-border first:border-t-0">
          <Switch
            checked={isShown(block)}
            onChange={(shown) => onChange(block, shown)}
            className="min-h-13 w-full flex-row-reverse justify-between gap-3 rounded-control text-body text-text"
          >
            <span className="flex flex-1 items-center gap-3 text-left">
              <span
                aria-hidden="true"
                className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface-2 text-text-2 dark:bg-surface-3"
              >
                <Icon className="size-[15px]" strokeWidth={2} />
              </span>
              {BLOCK_LABELS[block]}
            </span>
          </Switch>
        </li>
      ))}
    </ul>
  );
}

export function CustomizeOverlay({
  open,
  phone,
  trigger,
  isShown,
  onChange,
  onReset,
  onOpenChange,
}: {
  open: boolean;
  phone: boolean;
  /** The row that opens the sheet of a phone. */
  trigger?: ReactElement;
  isShown: (block: OverviewBlock) => boolean;
  onChange: (block: OverviewBlock, shown: boolean) => void;
  onReset: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  if (phone) {
    return trigger ? (
      <BottomSheet
        trigger={trigger}
        title={OVERVIEW_COPY.customizeTitle}
        open={open}
        onOpenChange={onOpenChange}
        footer={
          <Button size="lg" onClick={() => onOpenChange(false)}>
            {OVERVIEW_COPY.customizeDone}
          </Button>
        }
      >
        <p className="text-small text-text-muted">
          {OVERVIEW_COPY.customizeIntro}
        </p>
        <Choices isShown={isShown} onChange={onChange} />
      </BottomSheet>
    ) : null;
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(460px,calc(100%-3rem))]">
        <div className="flex items-start justify-between gap-3">
          <DialogTitle>{OVERVIEW_COPY.customizeTitle}</DialogTitle>
          <DialogCloseButton />
        </div>
        <DialogDescription>{OVERVIEW_COPY.customizeIntro}</DialogDescription>
        <Choices isShown={isShown} onChange={onChange} />
        <DialogActions divided className="justify-between">
          <Button variant="ghost" onClick={onReset}>
            {OVERVIEW_COPY.customizeReset}
          </Button>
          <Button onClick={() => onOpenChange(false)}>
            {OVERVIEW_COPY.customizeDone}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
