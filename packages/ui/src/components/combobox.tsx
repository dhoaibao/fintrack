import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Plus } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { cn } from '../lib/cn.js';
import { floatingSurface } from './floating-layer.js';
import { Input, type InputProps } from './input.js';
import { RedesignScope } from './redesign-scope.js';
import {
  isComposing,
  keepInView,
  listDivider,
  listHeading,
  listRow,
  listRowActive,
  matchRange,
  OptionText,
  OptionTrailing,
  type ListOption,
} from './select.js';

export type ComboboxItem = ListOption;

export type ComboboxProps = Omit<
  InputProps,
  'label' | 'value' | 'defaultValue' | 'onChange' | 'onSelect' | 'role'
> & {
  /** Names the field and its list. */
  label: string;
  /** The text of the field, free to differ from every item. */
  value: string;
  onValueChange: (value: string) => void;
  /** What can be suggested. The text filters them by their label. */
  items: readonly ComboboxItem[];
  /** A suggestion was picked; the text is already its label. */
  onSelect?: (item: ComboboxItem) => void;
  /** Over the suggestions, to say where they come from. */
  heading?: string;
  /** Under the row that keeps the typed text. */
  newTextNote?: string;
};

const sameText = (one: string, other: string) =>
  one.trim().normalize('NFC').toLowerCase() ===
  other.trim().normalize('NFC').toLowerCase();

function Highlighted({ label, typed }: { label: string; typed: string }) {
  const range = matchRange(label, typed);
  if (!range) return label;

  const characters = Array.from(label.normalize('NFC'));
  const part = (from: number, to?: number) =>
    characters.slice(from, to).join('');

  return (
    <>
      {part(0, range[0])}
      <b className="font-bold">{part(...range)}</b>
      {part(range[1])}
    </>
  );
}

/**
 * The field of the redesign that takes any text and suggests the caller's items
 * under it, on a phone too (ADR-044). The focus never leaves the field.
 */
export function Combobox({
  label,
  value,
  onValueChange,
  items,
  onSelect,
  heading,
  newTextNote = 'Tên mới',
  id,
  disabled,
  readOnly,
  onKeyDown,
  ...props
}: ComboboxProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const listId = `${fieldId}-list`;
  const headingId = `${fieldId}-heading`;

  const [open, setOpen] = useState(false);
  const [pointed, setPointed] = useState(0);

  const typed = value.trim();
  const matches = typed
    ? items.filter((item) => matchRange(item.label, typed))
    : items;
  const keeps =
    typed !== '' && !items.some((item) => sameText(item.label, typed));
  const count = matches.length + (keeps ? 1 : 0);
  const expanded = open && !disabled && !readOnly && count > 0;
  const active = Math.min(pointed, count - 1);
  const idOf = (index: number) => `${listId}-${index}`;

  function choose(index: number) {
    const item = matches[index];
    setOpen(false);
    // Past the items stands the row that keeps the text as it is.
    if (!item) return;
    onValueChange(item.label);
    onSelect?.(item);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || isComposing(event)) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setPointed(expanded ? Math.min(active + 1, count - 1) : 0);
    } else if (expanded && event.key === 'ArrowUp') {
      event.preventDefault();
      setPointed(Math.max(active - 1, 0));
    } else if (expanded && event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    }
  }

  const rowProps = (index: number) => ({
    id: idOf(index),
    ref: index === active ? keepInView : undefined,
    role: 'option',
    'aria-selected': index === active,
    onClick: () => choose(index),
    onPointerMove: () => setPointed(index),
  });

  const suggestions = matches.map((item, index) => (
    <div
      key={item.value}
      {...rowProps(index)}
      className={cn(listRow, 'min-h-13', index === active && listRowActive)}
    >
      {item.leading}
      <OptionText
        label={<Highlighted label={item.label} typed={typed} />}
        description={item.description}
      />
      {item.trailing ? <OptionTrailing>{item.trailing}</OptionTrailing> : null}
    </div>
  ));

  return (
    <RedesignScope>
      <PopoverPrimitive.Root open={expanded} onOpenChange={setOpen}>
        <PopoverPrimitive.Anchor asChild>
          <Input
            {...props}
            id={fieldId}
            label={label}
            disabled={disabled}
            readOnly={readOnly}
            value={value}
            role="combobox"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={expanded ? idOf(active) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            onChange={(event) => {
              onValueChange(event.target.value);
              setOpen(true);
              setPointed(0);
            }}
            onKeyDown={handleKeyDown}
          />
        </PopoverPrimitive.Anchor>
        {/*
          No portal: inside a dialog the list then scrolls with it. As a layer
          of its own, it takes Escape before the dialog does.
        */}
        <PopoverPrimitive.Content
          role="presentation"
          align="start"
          sideOffset={8}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (event.isComposing) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if ((event.target as Element).id === fieldId) {
              event.preventDefault();
            }
          }}
          // A press in the list leaves the focus in the field.
          onMouseDown={(event) => event.preventDefault()}
          className={cn(
            floatingSurface,
            'max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) overflow-y-auto p-1.5',
          )}
        >
          <div
            id={listId}
            role="listbox"
            aria-label={label}
            className="text-body leading-[19px]"
          >
            {heading && matches.length > 0 ? (
              <div role="group" aria-labelledby={headingId}>
                <div id={headingId} className={listHeading}>
                  {heading}
                </div>
                {suggestions}
              </div>
            ) : (
              suggestions
            )}
            {keeps ? (
              <>
                {matches.length > 0 ? (
                  <div aria-hidden="true" className={listDivider} />
                ) : null}
                <div
                  {...rowProps(matches.length)}
                  className={cn(
                    listRow,
                    'min-h-12',
                    active === matches.length && listRowActive,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface-2 text-text-2 dark:bg-surface-3"
                  >
                    <Plus className="size-[15px]" />
                  </span>
                  <OptionText
                    label={`Dùng “${typed}”`}
                    description={newTextNote}
                  />
                </div>
              </>
            ) : null}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Root>
    </RedesignScope>
  );
}
