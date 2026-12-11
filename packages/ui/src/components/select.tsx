import {
  Check,
  ChevronDown,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react';
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { bottomSheetRow } from './bottom-sheet.js';
import { FieldError } from './field-error.js';
import { FloatingLayer } from './floating-layer.js';
import { redesignField, redesignLabel } from './input.js';
import { chipFrame, PickerChip } from './picker-chip.js';

export type ListOption = {
  value: string;
  label: string;
  /** A second line under the label. */
  description?: ReactNode;
  /** Before the label, such as an icon box. */
  leading?: ReactNode;
  /** At the end of the row, such as a balance. */
  trailing?: ReactNode;
};

export type SelectOption = ListOption & {
  /** The heading it stands under. */
  group?: string;
  disabled?: boolean;
};

export type SelectProps = {
  /** Names the field and the layer it opens. */
  label: string;
  options: readonly SelectOption[];
  /** The chosen value, or null for none. Leave it out to let the field hold it. */
  value?: string | null;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  error?: ReactNode;
  disabled?: boolean;
  /** Puts a field in the layer that filters the options by their label. */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  id?: string;
  /** Of the field that opens the list. */
  className?: string;
  /** The last row of the list, which does something and never is the value. */
  action?: SelectAction;
  /**
   * Opens the list from a chip with this icon instead of a field (ADR-071).
   * The label is then heard and not seen.
   */
  chipIcon?: LucideIcon;
};

export type SelectAction = {
  label: string;
  /** Called once the list has closed. */
  onSelect: () => void;
};

/** What the keys point at when they are on the action row. */
const ACTION_ROW = '\u0000action';

// What Select and Combobox share of their lists (docs/DESIGN.md, ADR-044).

/** As typed without Vietnamese marks, in any case. */
function searchKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd');
}

/** Where the typed text stands in a label, in characters of its NFC form. */
export function matchRange(
  label: string,
  typed: string,
): [start: number, end: number] | null {
  const query = searchKey(typed.trim());
  const characters = Array.from(label.normalize('NFC'));
  let key = '';
  const owners: number[] = [];
  characters.forEach((character, index) => {
    const part = searchKey(character);
    key += part;
    for (let unit = 0; unit < part.length; unit += 1) owners.push(index);
  });
  const found = key.indexOf(query);

  if (!query || found < 0) return null;
  return [owners[found]!, owners[found + query.length - 1]! + 1];
}

/** An input method, as for Vietnamese, still owns the key. */
export function isComposing(event: KeyboardEvent): boolean {
  // Safari ends a composition before the Enter that ends it, marked by 229.
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/** A ref for the active row. Not every DOM has scrollIntoView. */
export function keepInView(row: HTMLElement | null): void {
  row?.scrollIntoView?.({ block: 'nearest' });
}

export const listRow =
  'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control px-2.5';
export const listRowActive = 'bg-surface-2 dark:bg-surface-3';
export const listHeading =
  'px-2.5 pt-2 pb-1 text-overline text-text-muted uppercase';
export const listDivider = 'mx-1 my-1.5 h-px bg-border dark:bg-border-strong';

export function OptionText({
  label,
  description,
  strong,
}: {
  label: ReactNode;
  description?: ReactNode;
  strong?: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className={cn('truncate', strong && 'font-semibold')}>{label}</span>
      {description ? (
        <span className="text-caption font-medium text-text-muted">
          {description}
        </span>
      ) : null}
    </span>
  );
}

export function OptionTrailing({
  children,
  sheet,
}: {
  children: ReactNode;
  sheet?: boolean;
}) {
  return (
    <span
      className={cn(
        'flex-none font-semibold whitespace-nowrap text-text-2 tabular-nums',
        sheet ? 'text-body' : 'text-small leading-[19px]',
      )}
    >
      {children}
    </span>
  );
}

type Section = { group?: string; options: SelectOption[] };

/** The options by group, each group where it first appears. */
function sectionsOf(options: readonly SelectOption[]): Section[] {
  const sections = new Map<string | undefined, SelectOption[]>();
  for (const option of options) {
    const section = sections.get(option.group);
    if (section) section.push(option);
    else sections.set(option.group, [option]);
  }
  return Array.from(sections, ([group, members]) => ({
    group,
    options: members,
  }));
}

/** Mounted while the layer is open, so each opening starts afresh. */
function SelectList({
  label,
  options,
  selected,
  onPick,
  searchable,
  searchPlaceholder,
  emptyMessage,
  focusRef,
  action,
}: {
  label: string;
  options: readonly SelectOption[];
  selected: string | null;
  onPick: (value: string) => void;
  searchable: boolean;
  searchPlaceholder: string;
  emptyMessage: string;
  /** Set to what takes the focus when the layer opens. */
  focusRef: RefObject<HTMLElement | null>;
  action?: SelectAction;
}) {
  const sheet = usePhoneViewport();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [pointed, setPointed] = useState(selected);

  const sections = sectionsOf(
    query.trim()
      ? options.filter((option) => matchRange(option.label, query))
      : options,
  );
  const shown = sections.flatMap((section) => section.options);
  const enabled = shown.filter((option) => !option.disabled);
  // What the keys can stand on: the enabled options, then the action row.
  const stops = enabled.map((option) => option.value);
  if (action) stops.push(ACTION_ROW);
  const current =
    pointed !== null && stops.includes(pointed) ? pointed : stops[0];
  const active = enabled.find((option) => option.value === current);
  const idOf = (option: SelectOption) => `${listId}-${shown.indexOf(option)}`;
  const actionId = `${listId}-action`;
  const onAction = current === ACTION_ROW;
  const activeId = onAction ? actionId : active ? idOf(active) : undefined;
  // On a phone a focused search field would raise the keyboard over the list.
  const focusSearch = searchable && !sheet;

  function onKeyDown(event: KeyboardEvent) {
    if (isComposing(event)) return;

    const at = current === undefined ? -1 : stops.indexOf(current);
    const moves: Record<string, number> = {
      ArrowDown: Math.min(at + 1, stops.length - 1),
      ArrowUp: Math.max(at - 1, 0),
      Home: 0,
      End: stops.length - 1,
    };
    const to = moves[event.key];

    if (to !== undefined) {
      event.preventDefault();
      setPointed(stops[to] ?? null);
    } else if (
      event.key === 'Enter' ||
      // In the search field a space is text.
      (event.key === ' ' && event.target instanceof HTMLDivElement)
    ) {
      event.preventDefault();
      if (onAction) action?.onSelect();
      else if (active) onPick(active.value);
    }
  }

  /** The look of a row, with the mark of the keys when they are on it. */
  const rowLook = (pointedAt: boolean) =>
    sheet
      ? [
          bottomSheetRow,
          'min-h-14 cursor-pointer gap-3 border-t border-border first:border-t-0',
          // A tap needs no pointed row; the keys do.
          pointedAt &&
            'group-has-focus-visible/layer:bg-surface-2 dark:group-has-focus-visible/layer:bg-surface-3',
        ]
      : [listRow, pointedAt && listRowActive];

  const row = (option: SelectOption) => {
    const chosen = option.value === selected;
    const pointedAt = option === active;

    return (
      <div
        key={option.value}
        id={idOf(option)}
        ref={pointedAt ? keepInView : undefined}
        role="option"
        aria-selected={chosen}
        aria-disabled={option.disabled || undefined}
        onClick={option.disabled ? undefined : () => onPick(option.value)}
        onPointerMove={
          option.disabled ? undefined : () => setPointed(option.value)
        }
        // The focus stays where the keys are read.
        onMouseDown={(event) => event.preventDefault()}
        className={cn(
          rowLook(pointedAt),
          !sheet && option.description && 'min-h-12',
          searchable && (sheet ? 'scroll-mt-14' : 'scroll-mt-12'),
          option.disabled && 'cursor-not-allowed text-text-muted opacity-55',
        )}
      >
        {sheet ? (
          <span
            aria-hidden="true"
            className={cn(
              'size-4.5 flex-none rounded-full bg-surface',
              chosen
                ? 'border-[5px] border-primary'
                : 'border-[1.5px] border-border-strong',
            )}
          />
        ) : null}
        {option.leading}
        <OptionText
          label={option.label}
          description={option.description}
          strong={chosen}
        />
        {option.trailing ? (
          <OptionTrailing sheet={sheet}>{option.trailing}</OptionTrailing>
        ) : null}
        {chosen && !sheet ? (
          <Check
            aria-hidden="true"
            className="size-4 flex-none text-primary"
            strokeWidth={2.4}
          />
        ) : null}
      </div>
    );
  };

  const search = (
    <input
      ref={(node) => {
        if (focusSearch) focusRef.current = node;
      }}
      type="text"
      role="combobox"
      aria-label={searchPlaceholder}
      aria-expanded="true"
      aria-controls={listId}
      aria-activedescendant={activeId}
      aria-autocomplete="list"
      autoComplete="off"
      placeholder={searchPlaceholder}
      value={query}
      onChange={(event) => {
        setQuery(event.target.value);
        setPointed(null);
      }}
      onKeyDown={onKeyDown}
      className={
        sheet
          ? cn(redesignField(false), 'pl-9')
          : 'min-w-0 flex-1 bg-transparent text-body text-text caret-primary outline-hidden placeholder:text-text-muted'
      }
    />
  );

  return (
    <div className="group/layer">
      {searchable ? (
        // It stays in view while the list scrolls under it.
        <div
          className={cn(
            'sticky z-10 bg-surface dark:bg-surface-2',
            sheet
              ? '-top-0.75 -mt-0.75 pt-0.75 pb-3'
              : '-top-1.5 -mt-1.5 pt-1.5',
          )}
        >
          {sheet ? (
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-3 size-4 text-text-muted"
              />
              {search}
            </div>
          ) : (
            <div className="mb-1 flex h-9.5 items-center gap-2 border-b border-border px-2.5 dark:border-border-strong">
              <Search
                aria-hidden="true"
                className="size-4 flex-none text-text-muted"
              />
              {search}
            </div>
          )}
        </div>
      ) : null}
      <div
        ref={(node) => {
          if (!focusSearch) focusRef.current = node;
        }}
        id={listId}
        role="listbox"
        aria-label={label}
        aria-activedescendant={searchable && !sheet ? undefined : activeId}
        tabIndex={focusSearch ? -1 : 0}
        onKeyDown={onKeyDown}
        className="text-body leading-[19px] text-text outline-hidden"
      >
        {sections.map((section, index) => {
          if (section.group === undefined) return section.options.map(row);

          const headingId = `${listId}-group-${index}`;
          return (
            <div key={section.group}>
              {index > 0 ? (
                <div aria-hidden="true" className={listDivider} />
              ) : null}
              <div role="group" aria-labelledby={headingId}>
                <div id={headingId} className={listHeading}>
                  {section.group}
                </div>
                {section.options.map(row)}
              </div>
            </div>
          );
        })}
        {action ? (
          <>
            {!sheet && shown.length > 0 ? (
              <div aria-hidden="true" className={listDivider} />
            ) : null}
            <div
              id={actionId}
              ref={onAction ? keepInView : undefined}
              role="option"
              aria-selected={false}
              onClick={action.onSelect}
              onPointerMove={() => setPointed(ACTION_ROW)}
              onMouseDown={(event) => event.preventDefault()}
              className={cn(rowLook(onAction))}
            >
              <span
                aria-hidden="true"
                className="flex size-7 flex-none items-center justify-center rounded-icon-sm bg-surface-2 text-primary dark:bg-surface-3"
              >
                <Plus className="size-[15px]" />
              </span>
              <OptionText label={action.label} />
            </div>
          </>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <p role="status" className="px-2.5 py-2.5 text-body text-text-muted">
          {emptyMessage}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The field of the redesign that picks one value from a list (ADR-044): a
 * popover under it, or a BottomSheet on a phone.
 */
export function Select({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder: givenPlaceholder,
  error,
  disabled,
  searchable = false,
  searchPlaceholder: givenSearchPlaceholder,
  emptyMessage: givenEmptyMessage,
  id,
  className,
  action,
  chipIcon,
}: SelectProps) {
  const copy = useCopy(UI_COPY);
  const placeholder = givenPlaceholder ?? copy.choose;
  const searchPlaceholder = givenSearchPlaceholder ?? copy.search;
  const emptyMessage = givenEmptyMessage ?? copy.nothing;
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const valueId = `${fieldId}-value`;
  const errorId = `${fieldId}-error`;
  const invalid = Boolean(error);

  const [open, setOpen] = useState(false);
  const [ownValue, setOwnValue] = useState(defaultValue ?? null);
  const selected = value === undefined ? ownValue : value;
  const chosen = options.find((option) => option.value === selected);
  const focusRef = useRef<HTMLElement>(null);

  function pick(next: string) {
    setOpen(false);
    if (next === selected) return;
    setOwnValue(next);
    onValueChange?.(next);
  }

  const triggerProps = {
    id: fieldId,
    disabled,
    'aria-labelledby': `${labelId} ${valueId}`,
    'aria-describedby': invalid ? errorId : undefined,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setOpen(true);
      }
    },
  };

  return (
    <div className={chipIcon ? chipFrame : 'flex flex-col gap-1.5'}>
      <label
        id={labelId}
        htmlFor={fieldId}
        className={chipIcon ? 'sr-only' : redesignLabel(disabled)}
      >
        {label}
      </label>
      <FloatingLayer
        title={label}
        open={open}
        onOpenChange={setOpen}
        popoverClassName="w-(--radix-popover-trigger-width) min-w-70"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const target = focusRef.current;
          target?.focus({ preventScroll: true });
          // The popover has its place and height only after this frame.
          requestAnimationFrame(() => {
            const row = target?.getAttribute('aria-activedescendant');
            if (row) keepInView(document.getElementById(row));
          });
        }}
        trigger={
          chipIcon ? (
            <PickerChip
              {...triggerProps}
              icon={chipIcon}
              valueId={valueId}
              text={chosen?.label ?? placeholder}
              missing={!chosen}
              className={className}
            />
          ) : (
            <button
              type="button"
              {...triggerProps}
              className={cn(
                redesignField(invalid),
                'group flex cursor-pointer items-center gap-2 text-left data-[state=open]:border-primary data-[state=open]:shadow-halo-field disabled:cursor-not-allowed',
                invalid &&
                  'data-[state=open]:border-danger data-[state=open]:shadow-halo-error',
                className,
              )}
            >
              <span
                id={valueId}
                className="flex min-w-0 flex-1 items-center gap-2"
              >
                {chosen ? (
                  <>
                    {chosen.leading}
                    <span className="truncate">{chosen.label}</span>
                  </>
                ) : (
                  <span className="truncate text-text-muted">
                    {placeholder}
                  </span>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 flex-none text-text-muted group-data-[state=open]:text-primary"
              />
            </button>
          )
        }
      >
        <SelectList
          label={label}
          options={options}
          selected={selected}
          onPick={pick}
          searchable={searchable}
          searchPlaceholder={searchPlaceholder}
          emptyMessage={emptyMessage}
          focusRef={focusRef}
          action={
            action && {
              label: action.label,
              onSelect: () => {
                setOpen(false);
                action.onSelect();
              },
            }
          }
        />
      </FloatingLayer>
      {invalid ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
