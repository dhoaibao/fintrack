import {
  formatVnd,
  parseItemsWithRules,
  parseQuickAddInputSchema,
  splitQuickInput,
  type Category,
  type Language,
  type MerchantRule,
  type Wallet,
} from '@fintrack/shared';
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  cn,
  useCopy,
  useLanguage,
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
  useMemo,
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
import { addDaysToIsoDate, getTodayIsoDate } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useMerchantRulesQuery,
  useSaveQuickAddMutation,
  useWalletsQuery,
} from '../lib/workspace.js';
import { pickableWallets } from '../lib/wallets.js';
import {
  confidenceBadge,
  toDraft,
  toSaveItem,
  type DraftItem,
} from '../quick-add/draft.js';
import {
  describeQuickAddError,
  saveMayHaveHappened,
  unknownSaveText,
} from '../quick-add/errors.js';
import { useParse } from '../quick-add/use-parse.js';
import type { QuickAddHandover } from '../quick-add/use-quick-add-host.js';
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

type Reading =
  | { type: 'commands' }
  | { type: 'over-limit' }
  | { type: 'preview'; drafts: DraftItem[] };

/** What the rule engine reads in the text, here in the browser. */
function readText(
  text: string,
  context: {
    today: string;
    wallets: readonly Wallet[];
    categories: readonly Category[];
    merchantRules: readonly MerchantRule[];
    language: Language;
  },
): Reading {
  if (splitQuickInput(text).length === 0) return { type: 'commands' };
  const input = parseQuickAddInputSchema.safeParse({ text });
  if (!input.success) return { type: 'over-limit' };
  const drafts = parseItemsWithRules(input.data.text, context).map(toDraft);
  const hasAmount = drafts.some(
    ({ parsed }) => parsed.amount !== null || parsed.split !== null,
  );
  return hasAmount ? { type: 'preview', drafts } : { type: 'commands' };
}

const isCertain = (draft: DraftItem) =>
  confidenceBadge(draft)?.tone === 'certain';

/** Whether the item that would be saved is the one that was shown. */
function isSameItem({ parsed: a }: DraftItem, { parsed: b }: DraftItem) {
  return (
    a.kind === b.kind &&
    a.amount === b.amount &&
    a.merchant === b.merchant &&
    a.categoryId === b.categoryId &&
    a.walletId === b.walletId &&
    a.occurredAt === b.occurredAt &&
    a.split?.totalAmount === b.split?.totalAmount &&
    a.split?.peopleCount === b.split?.peopleCount
  );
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

function Chip({ name, value }: { name: string; value: string }) {
  return (
    <span className="inline-flex h-6.5 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-caption">
      <span className="font-medium text-text-muted">{name}</span>
      <strong className="font-semibold tabular-nums">{value}</strong>
    </span>
  );
}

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
  const language = useLanguage();
  const copy = shellCopy.palette;
  const {
    openAddTransaction,
    openQuickAdd,
    announceQuickSave,
    hasUnknownQuickSave,
  } = useTransactionModal();
  const { workspaceId, timezone } = useActiveWorkspace();
  const listed = useWalletsQuery(workspaceId).data;
  // The rules of the palette read what quick add of the server reads.
  const wallets = useMemo(() => listed && pickableWallets(listed), [listed]);
  const categories = useCategoriesQuery(workspaceId).data;
  const merchantRules = useMerchantRulesQuery(workspaceId).data;
  const { parse, cancel } = useParse(workspaceId);
  const saveMutation = useSaveQuickAddMutation(workspaceId ?? '');
  const listId = useId();
  const phone = useMediaQuery(PHONE_QUERY);

  const [text, setText] = useState('');
  const [selected, setSelected] = useState(0);
  // From ↵ on an item to save until the palette is done with it.
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  const saving = useRef(false);
  const closed = useRef(false);
  // The next screen takes the focus.
  const leaving = useRef(false);
  const [openedFrom] = useState(() => document.activeElement);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  const today = getTodayIsoDate(timezone);
  const reading = readText(text, {
    today,
    wallets: wallets ?? [],
    categories: categories ?? [],
    merchantRules: merchantRules ?? [],
    language,
  });
  const drafts = reading.type === 'preview' ? reading.drafts : null;
  const only = drafts?.length === 1 ? drafts[0]! : null;
  const dataReady =
    workspaceId !== null &&
    wallets !== undefined &&
    categories !== undefined &&
    merchantRules !== undefined;
  const savesOnEnter =
    dataReady && only !== null && isCertain(only) && !hasUnknownQuickSave();

  const key = toSearchKey(text);
  const matches = (command: Command) =>
    toSearchKey(labelOf(shellCopy, command)).includes(key);
  const screens =
    reading.type === 'commands'
      ? openScreens().filter(matches)
      : // The canvas keeps the screens under a preview.
        reading.type === 'preview'
        ? openScreens()
        : [];
  const actions = reading.type === 'commands' ? ACTIONS.filter(matches) : [];
  const commands: Command[] = [...screens, ...actions];
  // The preview is the first choice when there is one.
  const offset = drafts ? 1 : 0;
  const count = offset + commands.length;
  const active = Math.min(selected, Math.max(count - 1, 0));
  const optionId = (index: number) => `${listId}-${index}`;

  function leave() {
    leaving.current = true;
    closed.current = true;
    onClose();
  }

  function handOver(nextText: string | undefined, handover: QuickAddHandover) {
    leave();
    openQuickAdd(nextText, handover);
  }

  function run(command: Command) {
    if (busy.current || closed.current) return;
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

  async function submit(shown: DraftItem[]) {
    if (busy.current || closed.current) return;
    busy.current = true;
    // S02 goes on with an unsettled save, and the text here is dropped.
    if (hasUnknownQuickSave()) return handOver(undefined, { parse: true });
    if (!savesOnEnter) return handOver(text, { parse: true });

    setWorking(true);
    const result = await parse(text);
    // Closed while the parse was on its way: nothing is saved.
    if (closed.current) return;
    if (!result) return handOver(text, { parse: true });
    const [item, ...rest] = result.drafts;
    if (
      !item ||
      rest.length > 0 ||
      !isCertain(item) ||
      !isSameItem(shown[0]!, item)
    ) {
      return handOver(text, { result, error: null });
    }

    const input = { learn: true, items: [toSaveItem(item)] };
    saving.current = true;
    try {
      const transactions = await saveMutation.mutateAsync({
        parseId: result.id,
        input,
      });
      announceQuickSave(result.id, transactions);
      closed.current = true;
      onClose();
    } catch (cause) {
      if (saveMayHaveHappened(cause, false)) {
        const message = `${describeQuickAddError(cause)} ${unknownSaveText()}`;
        handOver(text, { unknownSave: { result, input, text, message } });
      } else {
        handOver(text, { result, error: describeQuickAddError(cause) });
      }
    }
  }

  function activate(index: number) {
    if (drafts && index === 0) void submit(drafts);
    else {
      const command = commands[index - offset];
      if (command) run(command);
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.key === 'Process') return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (count === 0 || busy.current) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((active + step + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) activate(active);
    }
  }

  function handleOpenChange(open: boolean) {
    // Closing while a save is on its way would hide how it ended.
    if (open || saving.current) return;
    closed.current = true;
    cancel();
    onClose();
  }

  const categoryName = (categoryId: string | null) =>
    categories?.find(({ id }) => id === categoryId)?.name ?? copy.unread;
  const walletName = (walletId: string | null) =>
    wallets?.find(({ id }) => id === walletId)?.name ?? copy.unread;
  const dayName = (date: string) => {
    if (date === today) return copy.today;
    if (date === addDaysToIsoDate(today, -1)) return copy.yesterday;
    return date.split('-').reverse().join('/');
  };

  const row = (command: Command, index: number) => (
    <CommandRow
      key={command.name}
      id={optionId(index)}
      command={command}
      label={labelOf(shellCopy, command)}
      active={active === index}
      onClick={() => activate(index)}
      onMouseMove={() => !busy.current && setSelected(index)}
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
            // What is being saved stays as it reads.
            readOnly={working}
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
            {drafts ? (
              <div
                ref={active === 0 ? keepInView : undefined}
                id={optionId(0)}
                role="option"
                aria-selected={active === 0}
                aria-disabled={working}
                onClick={() => activate(0)}
                onMouseMove={() => !busy.current && setSelected(0)}
                className={cn(
                  'm-2.5 mb-0 flex cursor-pointer flex-col gap-2.5 rounded-[12px] border border-primary/30 bg-primary-soft p-3',
                  active === 0 && 'shadow-halo-field',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
                    <Plus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2}
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="text-body font-semibold text-text">
                      {copy.add}
                    </span>
                    <span className="text-caption leading-[17px] font-medium text-text-muted">
                      {only
                        ? savesOnEnter || working
                          ? copy.understood
                          : copy.check
                        : copy.checkSeveral(drafts.length)}
                    </span>
                  </span>
                  <span role="status" className={KEY_CAP}>
                    {working
                      ? copy.saving
                      : savesOnEnter
                        ? copy.enterSaves
                        : copy.enterChecks}
                  </span>
                </div>
                {only ? (
                  <div className="flex flex-wrap gap-1.5 pl-10.5">
                    <Chip
                      name={copy.amount}
                      value={
                        only.amount === null
                          ? copy.unread
                          : `${only.kind === 'expense' ? '−' : '+'}${formatVnd(only.amount)} ₫`
                      }
                    />
                    <Chip
                      name={copy.category}
                      value={categoryName(only.categoryId)}
                    />
                    <Chip
                      name={copy.wallet}
                      value={walletName(only.walletId)}
                    />
                    <Chip name={copy.date} value={dayName(only.occurredAt)} />
                  </div>
                ) : null}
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
              {reading.type === 'over-limit' ? copy.overLimit : copy.nothing}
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
