import { parseQuickAddInputSchema, splitQuickInput } from '@fintrack/shared';
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  cn,
  useCopy,
} from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  Bell,
  ChevronRight,
  Cpu,
  CreditCard,
  LayoutGrid,
  PieChart,
  Plus,
  Repeat,
  Search,
  Settings,
  Sparkle,
  Target,
  Wallet as WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { FEATURES } from '../lib/features.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { SETTINGS_PATH } from '../settings/path.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { SHELL_COPY } from './copy.js';

// How long after G a T still makes the shortcut.
const SEQUENCE_MS = 1000;

// Every screen of the navigation, in its order (ADR-084). The one shortcut is
// the one the canvas shows (ADR-018).
const SCREENS = [
  { to: '/', name: 'overview', icon: LayoutGrid, keys: [] },
  {
    to: '/transactions',
    name: 'transactions',
    icon: ArrowLeftRight,
    keys: ['G', 'T'],
  },
  { to: RECURRING_RULES_PATH, name: 'recurring', icon: Repeat, keys: [] },
  { to: WALLETS_PATH, name: 'wallets', icon: WalletIcon, keys: [] },
  { to: '/budget', name: 'budget', icon: PieChart, keys: [] },
  { to: GOALS_PATH, name: 'goals', icon: Target, keys: [] },
  { to: DEBTS_PATH, name: 'debts', icon: CreditCard, keys: [] },
  { to: SETTINGS_PATH, name: 'settings', icon: Settings, keys: [] },
  { to: AI_PROVIDERS_PATH, name: 'aiProviders', icon: Cpu, keys: [] },
  {
    to: NOTIFICATION_SETTINGS_PATH,
    name: 'notificationSettings',
    icon: Bell,
    keys: [],
  },
] as const;

/** The screens that are open: Ví follows the flag of the wallets. */
function openScreens() {
  return SCREENS.filter(
    (screen) => screen.to !== WALLETS_PATH || FEATURES.walletManagement,
  );
}

const ACTIONS = [
  { action: 'add', name: 'add', icon: Plus, keys: [] },
  { action: 'quick-add', name: 'quickAdd', icon: Sparkle, keys: [] },
] as const;

type Command = (typeof SCREENS)[number] | (typeof ACTIONS)[number];

function labelOf(copy: (typeof SHELL_COPY)['vi'], { name }: Command): string {
  return name === 'aiProviders' ||
    name === 'notificationSettings' ||
    name === 'add' ||
    name === 'quickAdd'
    ? copy.palette[name]
    : copy.nav[name];
}

/** As typed without Vietnamese marks, in any case. */
function toSearchKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

/** What the text asks for: a screen or an action, or quick add to read it. */
function readText(text: string): 'commands' | 'entry' | 'over-limit' {
  if (splitQuickInput(text).length === 0) return 'commands';
  if (!parseQuickAddInputSchema.safeParse({ text }).success) {
    return 'over-limit';
  }
  // An amount has a digit, and no screen or action has one in its name.
  return /\p{Nd}/u.test(text) ? 'entry' : 'commands';
}

/** The shortcuts belong to the shell with a side; a phone has none. */
function hasShortcuts(): boolean {
  return !window.matchMedia(PHONE_QUERY).matches;
}

function isDialogOpen(): boolean {
  return (
    document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    ) !== null
  );
}

/** ⌘K or Ctrl+K opens the palette, and G then T goes to the transactions. */
export function usePaletteShortcuts(onOpen: () => void) {
  const navigate = useNavigate();
  const gPressedAt = useRef<number | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const startedAt = gPressedAt.current;
      gPressedAt.current = null;
      // A key that belongs to an input method, as with Telex.
      if (event.isComposing || event.key === 'Process' || !hasShortcuts())
        return;
      const key = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      if (key === 'k' && command && !event.altKey && !event.shiftKey) {
        // Also when nothing opens: the browser's own use of it takes focus away.
        event.preventDefault();
        if (!event.repeat && !isDialogOpen()) onOpen();
        return;
      }
      if (command || event.altKey || event.shiftKey || event.repeat) return;
      if (isTypingTarget(event.target) || isDialogOpen()) return;
      if (key === 'g') {
        gPressedAt.current = Date.now();
      } else if (
        key === 't' &&
        startedAt !== null &&
        Date.now() - startedAt <= SEQUENCE_MS
      ) {
        event.preventDefault();
        void navigate({ to: '/transactions', search: {} });
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate, onOpen]);
}

/**
 * A ref for the selected option: the list scrolls in a low window, and the
 * focus stays in the field, so nothing else brings the option into view. Not
 * every DOM has scrollIntoView.
 */
function keepInView(option: HTMLElement | null): void {
  option?.scrollIntoView?.({ block: 'nearest' });
}

const KEY_CAP =
  'inline-flex h-5.5 min-w-5.5 flex-none items-center justify-center rounded-kbd border border-border bg-surface-2 px-1.5 font-sans text-overline tracking-normal text-text-muted';

function CommandRow({
  command,
  label,
  ...props
}: {
  command: Command;
  label: string;
  id: string;
  active: boolean;
  onClick: () => void;
  onMouseMove: () => void;
}) {
  const { active, ...rest } = props;
  const Icon: LucideIcon = command.icon;
  return (
    <div
      ref={active ? keepInView : undefined}
      role="option"
      aria-selected={active}
      className={cn(
        'flex h-11 flex-none cursor-pointer items-center gap-3 rounded-control px-2.5',
        active && 'bg-primary-soft',
      )}
      {...rest}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-icon-sm',
          active ? 'bg-surface text-primary' : 'bg-surface-2 text-text-2',
        )}
      >
        <Icon aria-hidden="true" className="size-[15px]" strokeWidth={2} />
      </span>
      <span className="flex-1 text-body text-text">{label}</span>
      <span aria-hidden="true" className="flex gap-1">
        {command.keys.map((key) => (
          <kbd key={key} className={KEY_CAP}>
            {key}
          </kbd>
        ))}
      </span>
      {active ? (
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 flex-none text-primary"
          strokeWidth={2}
        />
      ) : null}
    </div>
  );
}

const HEADING = 'px-2.5 pt-2 pb-1 text-overline text-text-muted uppercase';
const FOOTER_KEYS = [
  ['↑↓', 'move'],
  ['↵', 'choose'],
  ['Esc', 'close'],
] as const;

/** The command palette (ADR-018, ADR-047). Mounted only while open. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const shellCopy = useCopy(SHELL_COPY);
  const copy = shellCopy.palette;
  const { openAddTransaction, openQuickAdd, hasUnknownQuickSave } =
    useTransactionModal();
  const listId = useId();
  const phone = useMediaQuery(PHONE_QUERY);

  const [text, setText] = useState('');
  const [selected, setSelected] = useState(0);
  const closed = useRef(false);
  // The next screen takes the focus.
  const leaving = useRef(false);
  const [openedFrom] = useState(() => document.activeElement);

  useEffect(() => {
    closed.current = false;
  }, []);

  const reading = readText(text);
  const entry = reading === 'entry';

  const key = toSearchKey(text);
  const matches = (command: Command) =>
    toSearchKey(labelOf(shellCopy, command)).includes(key);
  const screens =
    reading === 'commands'
      ? openScreens().filter(matches)
      : // The canvas keeps the screens under the entry.
        entry
        ? openScreens()
        : [];
  const actions = reading === 'commands' ? ACTIONS.filter(matches) : [];
  const commands: Command[] = [...screens, ...actions];
  // The entry is the first choice when there is one.
  const offset = entry ? 1 : 0;
  const count = offset + commands.length;
  const active = Math.min(selected, Math.max(count - 1, 0));
  const optionId = (index: number) => `${listId}-${index}`;

  function leave() {
    leaving.current = true;
    closed.current = true;
    onClose();
  }

  /** Quick add takes the text, and sends it as soon as it can. */
  function readInQuickAdd() {
    if (closed.current) return;
    // It goes on with an unsettled save, and the text here is dropped.
    const unsettled = hasUnknownQuickSave();
    leave();
    openQuickAdd(unsettled ? undefined : text, { parse: true });
  }

  function run(command: Command) {
    if (closed.current) return;
    if ('to' in command) {
      closed.current = true;
      onClose();
      void navigate({ to: command.to, search: {} });
      return;
    }
    leave();
    if (command.action === 'add') openAddTransaction();
    else openQuickAdd();
  }

  function activate(index: number) {
    if (entry && index === 0) readInQuickAdd();
    else {
      const command = commands[index - offset];
      if (command) run(command);
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.key === 'Process') return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (count === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((active + step + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) activate(active);
    }
  }

  function handleOpenChange(open: boolean) {
    if (open) return;
    closed.current = true;
    onClose();
  }

  const row = (command: Command, index: number) => (
    <CommandRow
      key={command.name}
      id={optionId(index)}
      command={command}
      label={labelOf(shellCopy, command)}
      active={active === index}
      onClick={() => activate(index)}
      onMouseMove={() => setSelected(index)}
    />
  );

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (event.isComposing) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          // Without a trigger, Radix would leave the focus nowhere.
          event.preventDefault();
          if (!leaving.current && openedFrom instanceof HTMLElement) {
            openedFrom.focus();
          }
        }}
        // Held near the top, so that the field stays put as the list changes.
        className="mt-[12vh] mb-auto max-h-[76vh] w-[min(600px,calc(100%-2rem))] gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">{copy.title}</DialogTitle>
        <div className="flex h-13 shrink-0 items-center gap-2.5 border-b border-border px-3.5">
          <Search
            aria-hidden="true"
            className="size-4.5 shrink-0 text-primary"
            strokeWidth={2}
          />
          <input
            role="combobox"
            aria-label={copy.field}
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={count > 0 ? optionId(active) : undefined}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={text}
            placeholder={copy.field}
            onChange={(event) => {
              setText(event.target.value);
              setSelected(0);
            }}
            onKeyDown={handleKeyDown}
            className="min-w-0 flex-1 bg-transparent text-[16px] leading-[23px] font-medium text-text outline-hidden placeholder:text-text-muted"
          />
          {/* A phone has no Esc key. */}
          {phone ? <DialogCloseButton /> : <kbd className={KEY_CAP}>Esc</kbd>}
        </div>

        <div className="min-h-0 overflow-y-auto">
          <div
            id={listId}
            role="listbox"
            aria-label={copy.results}
            className="flex flex-col pb-2 empty:hidden"
          >
            {entry ? (
              <div
                ref={active === 0 ? keepInView : undefined}
                id={optionId(0)}
                role="option"
                aria-selected={active === 0}
                onClick={() => activate(0)}
                onMouseMove={() => setSelected(0)}
                className={cn(
                  'm-2.5 mb-0 flex cursor-pointer items-center gap-2.5 rounded-[12px] border border-primary/30 bg-primary-soft p-3',
                  active === 0 && 'shadow-halo-field',
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
                  <Sparkle
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2}
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="text-body font-semibold text-text">
                    {copy.quickAdd}
                  </span>
                  <span className="text-caption leading-[17px] font-medium text-text-muted">
                    {copy.read}
                  </span>
                </span>
                <span className={KEY_CAP}>{copy.enterReads}</span>
              </div>
            ) : null}

            {screens.length > 0 ? (
              <div
                role="group"
                aria-label={copy.screens}
                className="flex flex-col px-2"
              >
                <span aria-hidden="true" className={HEADING}>
                  {copy.screens}
                </span>
                {screens.map((screen, index) => row(screen, offset + index))}
              </div>
            ) : null}
            {actions.length > 0 ? (
              <div
                role="group"
                aria-label={copy.actions}
                className="flex flex-col px-2"
              >
                <span aria-hidden="true" className={HEADING}>
                  {copy.actions}
                </span>
                {actions.map((action, index) =>
                  row(action, offset + screens.length + index),
                )}
              </div>
            ) : null}
          </div>

          {count === 0 ? (
            <p role="status" className="px-4.5 py-3 text-body text-text-2">
              {reading === 'over-limit' ? copy.overLimit : copy.nothing}
            </p>
          ) : null}
        </div>

        {phone ? null : (
          <div
            aria-hidden="true"
            className="flex shrink-0 gap-3.5 border-t border-border px-3.5 py-2.5 text-caption font-medium text-text-muted"
          >
            {FOOTER_KEYS.map(([key, what]) => (
              <span key={key} className="flex items-center gap-1.5">
                <kbd className={KEY_CAP}>{key}</kbd>
                {copy[what]}
              </span>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
