import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import {
  Fragment,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { BottomSheet, bottomSheetRow } from './bottom-sheet.js';
import { floatingSurface } from './floating-layer.js';
import { RedesignScope } from './redesign-scope.js';
import { listDivider, listRow } from './select.js';

export type MenuItem = {
  key: string;
  label: string;
  /** Before the label. */
  icon?: ReactNode;
  /**
   * The name of the key that does the same, shown from 768px. The menu does not
   * listen for it.
   */
  shortcut?: string;
  /** It deletes something. */
  danger?: boolean;
  disabled?: boolean;
  /** A line sets it apart from the items before it. */
  separatorBefore?: boolean;
  /** Runs once the menu is closed and its trigger has the focus again. */
  onSelect: () => void;
};

/** A setting among the actions. Using its control leaves the menu open. */
export type MenuRow = {
  /** Shown at the start of the row. */
  label: string;
  /**
   * At the end of the row. It has one tab stop, as a SegmentedControl does. In
   * the menu, ArrowUp and ArrowDown leave it; the other arrows are its own.
   */
  control: ReactNode;
  /** The key of the item it stands above; without it the row is last. */
  before?: string;
};

export type MenuProps = {
  /** The element that opens the menu and gets the focus back. */
  trigger: ReactElement;
  /** Names the menu; on a phone it is the title of the sheet. */
  label: string;
  items: readonly MenuItem[];
  /**
   * What the menu is about, above the items and over a line. It is not an item,
   * and from 768px it does not widen the menu, so long text in it can truncate.
   */
  header?: ReactNode;
  row?: MenuRow;
  /**
   * Which edge of the trigger the menu lines up with from 768px: its end, as a
   * button at the end of a row needs, or its start.
   */
  align?: 'start' | 'end';
};

function ItemIcon({ item, sheet }: { item: MenuItem; sheet?: boolean }) {
  if (!item.icon) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex flex-none',
        sheet ? '[&_svg]:size-4.5' : '[&_svg]:size-4',
        item.danger ? 'text-danger' : 'text-text-2',
      )}
    >
      {item.icon}
    </span>
  );
}

function tabStop(row: HTMLElement): HTMLElement | undefined {
  return Array.from(
    row.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex]'),
  ).find((element) => element.tabIndex >= 0 && !element.matches(':disabled'));
}

/**
 * Up, down, Home, and End into and out of the control of a row. Radix moves
 * between items only and keeps the Tab key still, so it would never get there.
 */
function reachRow(event: KeyboardEvent<HTMLElement>) {
  const menu = event.currentTarget;
  const target = event.target as HTMLElement;
  const row = menu.querySelector<HTMLElement>('[data-menu-row]');
  const control = row ? tabStop(row) : undefined;
  if (!row || !control) return;

  const inRow = row.contains(target);
  // Inside the row these two belong to the control.
  if (inRow && (event.key === 'Home' || event.key === 'End')) return;

  const stops = Array.from(
    menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([data-disabled]), [data-menu-row]',
    ),
    (element) => (element === row ? control : element),
  );
  // Neither: the focus is on the menu itself.
  const at = stops.indexOf(inRow ? control : target);
  let next: HTMLElement | undefined;
  if (event.key === 'ArrowDown') next = stops[at + 1];
  else if (event.key === 'ArrowUp')
    next = at < 0 ? stops.at(-1) : stops[at - 1];
  else if (event.key === 'Home') next = stops[0];
  else if (event.key === 'End') next = stops.at(-1);
  else return;
  // From one item to another stays with Radix.
  if (!inRow && next !== control) return;

  event.preventDefault();
  event.stopPropagation();
  next?.focus();
}

function ControlRow({ row, sheet }: { row: MenuRow; sheet?: boolean }) {
  return (
    <div
      data-menu-row=""
      role="group"
      aria-label={row.label}
      // Space presses the control; the menu would take it for typing.
      onKeyDown={(event) => {
        if (event.key === ' ') event.stopPropagation();
      }}
      className={cn(
        'flex items-center justify-between gap-2',
        sheet ? bottomSheetRow : 'min-h-10 px-2.5 text-body text-text',
      )}
    >
      <span className="min-w-0 truncate">{row.label}</span>
      <div className="flex flex-none">{row.control}</div>
    </div>
  );
}

/**
 * The actions of the redesign on one thing (ADR-044): a menu beside its trigger,
 * or a BottomSheet of buttons on a phone.
 */
export function Menu({
  trigger,
  label,
  items,
  header,
  row,
  align = 'end',
}: MenuProps) {
  // Held here, so that the menu stays open when the width crosses over.
  const [open, setOpen] = useState(false);
  const phone = usePhoneViewport();
  const picked = useRef<(() => void) | null>(null);
  const found = items.findIndex((item) => item.key === row?.before);
  const rowAt = found < 0 ? items.length : found;

  /** The row among the rendered items, at its place. */
  function withRow(rendered: ReactNode[], sheet?: boolean) {
    if (!row) return rendered;
    return rendered.toSpliced(
      rowAt,
      0,
      <ControlRow key="menu-row" row={row} sheet={sheet} />,
    );
  }

  // An action may open a dialog. It waits until the menu has let go of the
  // focus, so that the menu does not take the focus back out of that dialog.
  function runPicked() {
    const run = picked.current;
    picked.current = null;
    // After the handlers of Radix, which move the focus to the trigger.
    if (run) queueMicrotask(run);
  }

  if (phone) {
    return (
      <BottomSheet
        trigger={trigger}
        title={label}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={runPicked}
      >
        {header ? (
          <>
            <div className="py-2.5">{header}</div>
            <div aria-hidden="true" className="h-px bg-border" />
          </>
        ) : null}
        {withRow(
          items.map((item) => (
            <Fragment key={item.key}>
              {item.separatorBefore ? (
                <div aria-hidden="true" className="h-px bg-border" />
              ) : null}
              <button
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  picked.current = item.onSelect;
                  setOpen(false);
                }}
                className={cn(
                  bottomSheetRow,
                  'cursor-pointer rounded-control text-left outline-hidden focus-visible:shadow-halo-button',
                  item.danger && 'text-danger',
                  'disabled:cursor-not-allowed disabled:text-text-muted disabled:opacity-55',
                )}
              >
                <ItemIcon item={item} sheet />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            </Fragment>
          )),
          true,
        )}
      </BottomSheet>
    );
  }

  return (
    <DropdownMenuPrimitive.Root open={open} onOpenChange={setOpen}>
      <DropdownMenuPrimitive.Trigger asChild>
        {trigger}
      </DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          align={align}
          sideOffset={8}
          // Never against the edge of the window.
          collisionPadding={8}
          aria-label={label}
          // Otherwise the trigger names the menu, over the label.
          aria-labelledby={undefined}
          onCloseAutoFocus={runPicked}
          onKeyDownCapture={reachRow}
          className={cn(
            floatingSurface,
            'max-h-(--radix-dropdown-menu-content-available-height) min-w-57.5 overflow-y-auto p-1.5',
            // A menu about something is as wide as the account menu of FND-09.
            header ? 'w-70' : null,
          )}
        >
          {/* Inside the content: the portal hands its ref to its own child. */}
          <RedesignScope>
            {header ? (
              <>
                {/* No width of its own: the items and the row set it. */}
                <div className="w-0 min-w-full px-2.5 pt-2 pb-2.5">
                  {header}
                </div>
                <DropdownMenuPrimitive.Separator className={listDivider} />
              </>
            ) : null}
            {withRow(
              items.map((item) => (
                <Fragment key={item.key}>
                  {item.separatorBefore ? (
                    <DropdownMenuPrimitive.Separator className={listDivider} />
                  ) : null}
                  <DropdownMenuPrimitive.Item
                    disabled={item.disabled}
                    // Typing finds a label, not the name of its shortcut.
                    textValue={item.label}
                    onSelect={() => {
                      picked.current = item.onSelect;
                    }}
                    className={cn(
                      listRow,
                      'min-h-9 text-body leading-[19px] outline-hidden select-none data-highlighted:bg-surface-2 dark:data-highlighted:bg-surface-3',
                      item.danger ? 'text-danger' : 'text-text',
                      'data-disabled:cursor-not-allowed data-disabled:text-text-muted data-disabled:opacity-55',
                    )}
                  >
                    <ItemIcon item={item} />
                    <span className="min-w-0 flex-1 truncate">
                      {item.label}
                    </span>
                    {item.shortcut ? (
                      <kbd className="inline-flex h-5.5 flex-none items-center rounded-kbd border border-border bg-surface-2 px-1.5 font-sans text-overline tracking-normal text-text-muted">
                        {item.shortcut}
                      </kbd>
                    ) : null}
                  </DropdownMenuPrimitive.Item>
                </Fragment>
              )),
            )}
          </RedesignScope>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}
