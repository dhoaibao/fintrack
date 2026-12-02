import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import {
  Fragment,
  useRef,
  useState,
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

export type MenuProps = {
  /** The element that opens the menu and gets the focus back. */
  trigger: ReactElement;
  /** Names the menu; on a phone it is the title of the sheet. */
  label: string;
  items: readonly MenuItem[];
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

/**
 * The actions of the redesign on one thing (ADR-044): a menu beside its trigger,
 * or a BottomSheet of buttons on a phone.
 */
export function Menu({ trigger, label, items }: MenuProps) {
  // Held here, so that the menu stays open when the width crosses over.
  const [open, setOpen] = useState(false);
  const phone = usePhoneViewport();
  const picked = useRef<(() => void) | null>(null);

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
        {items.map((item) => (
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
        ))}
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
          align="end"
          sideOffset={8}
          aria-label={label}
          // Otherwise the trigger names the menu, over the label.
          aria-labelledby={undefined}
          onCloseAutoFocus={runPicked}
          className={cn(
            floatingSurface,
            'max-h-(--radix-dropdown-menu-content-available-height) min-w-57.5 overflow-y-auto p-1.5',
          )}
        >
          {/* Inside the content: the portal hands its ref to its own child. */}
          <RedesignScope>
            {items.map((item) => (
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
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.shortcut ? (
                    <kbd className="inline-flex h-5.5 flex-none items-center rounded-kbd border border-border bg-surface-2 px-1.5 font-sans text-overline tracking-normal text-text-muted">
                      {item.shortcut}
                    </kbd>
                  ) : null}
                </DropdownMenuPrimitive.Item>
              </Fragment>
            ))}
          </RedesignScope>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}
