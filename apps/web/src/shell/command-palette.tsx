import {
  formatVnd,
  parseItemsWithRules,
  parseQuickAddInputSchema,
  splitQuickInput,
  type Category,
  type MerchantRule,
  type Wallet,
} from '@fintrack/shared';
import { Dialog, DialogContent, DialogTitle, cn } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  LayoutGrid,
  Plus,
  Sparkle,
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
import { addDaysToIsoDate, getTodayIsoDate } from '../lib/date.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useMerchantRulesQuery,
  useSaveQuickAddMutation,
  useWalletsQuery,
} from '../lib/workspace.js';
import {
  confidenceBadge,
  toDraft,
  toSaveItem,
  type DraftItem,
} from '../quick-add/draft.js';
import {
  describeQuickAddError,
  saveMayHaveHappened,
  UNKNOWN_SAVE,
} from '../quick-add/errors.js';
import { useParse } from '../quick-add/use-parse.js';
import type { QuickAddHandover } from '../quick-add/use-quick-add-host.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';

// How long after G a T still makes the shortcut.
const SEQUENCE_MS = 1000;

const UNREAD = 'Chưa rõ';

// Only the screens that are built. A shortcut is one the canvas shows.
const SCREENS = [
  { to: '/', label: 'Tổng quan', icon: LayoutGrid, keys: [] },
  {
    to: '/transactions',
    label: 'Giao dịch',
    icon: ArrowLeftRight,
    keys: ['G', 'T'],
  },
  // The canvas draws no shortcut for it (ADR-018).
  {
    to: AI_PROVIDERS_PATH,
    label: 'Nhà cung cấp AI',
    icon: Sparkle,
    keys: [],
  },
] as const;

const ACTIONS = [
  { action: 'add', label: 'Thêm giao dịch', icon: Plus, keys: [] },
  { action: 'quick-add', label: 'Nhập AI', icon: Sparkle, keys: [] },
] as const;

type Command = (typeof SCREENS)[number] | (typeof ACTIONS)[number];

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

function isDesktop(): boolean {
  return !(
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 1023px)').matches
  );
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
      if (event.isComposing || event.key === 'Process' || !isDesktop()) return;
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

function Chip({ name, value }: { name: string; value: string }) {
  return (
    <span className="inline-flex h-[30px] items-center gap-1.5 rounded-full bg-card px-3 text-small">
      <span className="font-semibold text-ink-500">{name}</span>
      <strong className="font-bold">{value}</strong>
    </span>
  );
}

function CommandRow({
  command,
  ...props
}: {
  command: Command;
  id: string;
  active: boolean;
  onClick: () => void;
  onMouseMove: () => void;
}) {
  const { active, ...rest } = props;
  const Icon: LucideIcon = command.icon;
  return (
    <div
      role="option"
      aria-selected={active}
      className={cn(
        'flex h-12 cursor-pointer items-center gap-3 rounded-md px-3',
        active && 'bg-ink-50',
      )}
      {...rest}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-700">
        <Icon aria-hidden="true" className="size-4" strokeWidth={2} />
      </span>
      <span className="flex-1 text-body-sm font-semibold">{command.label}</span>
      <span aria-hidden="true" className="flex gap-1">
        {command.keys.map((key) => (
          <kbd
            key={key}
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-xs bg-ink-100 px-1.5 font-sans text-caption font-semibold text-ink-600"
          >
            {key}
          </kbd>
        ))}
      </span>
    </div>
  );
}

const HEADING = 'px-3 pt-1.5 text-caption font-semibold text-ink-500';

/** The command palette of C-Shell.dc.html:201-231. Mounted only while open. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const {
    openAddTransaction,
    openQuickAdd,
    announceQuickSave,
    hasUnknownQuickSave,
  } = useTransactionModal();
  const { workspaceId, timezone } = useActiveWorkspace();
  const wallets = useWalletsQuery(workspaceId).data;
  const categories = useCategoriesQuery(workspaceId).data;
  const merchantRules = useMerchantRulesQuery(workspaceId).data;
  const { parse, cancel } = useParse(workspaceId);
  const saveMutation = useSaveQuickAddMutation(workspaceId ?? '');
  const listId = useId();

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
    toSearchKey(command.label).includes(key);
  const screens =
    reading.type === 'commands'
      ? SCREENS.filter(matches)
      : // The canvas keeps the screens under a preview.
        reading.type === 'preview'
        ? SCREENS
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
        const message = `${describeQuickAddError(cause)} ${UNKNOWN_SAVE}`;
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
    categories?.find(({ id }) => id === categoryId)?.name ?? UNREAD;
  const walletName = (walletId: string | null) =>
    wallets?.find(({ id }) => id === walletId)?.name ?? UNREAD;
  const dayName = (date: string) => {
    if (date === today) return 'Hôm nay';
    if (date === addDaysToIsoDate(today, -1)) return 'Hôm qua';
    return date.split('-').reverse().join('/');
  };

  const row = (command: Command, index: number) => (
    <CommandRow
      key={command.label}
      id={optionId(index)}
      command={command}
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
        className="mt-[12vh] mb-auto w-[min(600px,calc(100%-2rem))] max-h-[76vh] items-stretch gap-2.5 p-3.5 text-left *:shrink-0"
      >
        <DialogTitle className="sr-only">Tìm nhanh</DialogTitle>
        <div className="flex h-14 items-center gap-3 rounded-full bg-ink-100 px-[18px] focus-within:shadow-focus-ring">
          <Sparkle
            aria-hidden="true"
            className="size-5 shrink-0 text-brand-600"
            strokeWidth={2}
          />
          <input
            role="combobox"
            aria-label="Tìm màn hình hoặc gõ khoản chi"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={count > 0 ? optionId(active) : undefined}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={text}
            // What is being saved stays as it reads.
            readOnly={working}
            placeholder="Tìm màn hình hoặc gõ khoản chi"
            onChange={(event) => {
              setText(event.target.value);
              setSelected(0);
            }}
            onKeyDown={handleKeyDown}
            className="min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-ink-900 outline-hidden placeholder:font-medium placeholder:text-ink-500"
          />
          <kbd className="inline-flex h-[30px] items-center rounded-full bg-card px-2.5 font-sans text-caption font-semibold text-ink-500">
            Esc
          </kbd>
        </div>

        {/* One gap between all of them, as on the canvas. */}
        <div
          id={listId}
          role="listbox"
          aria-label="Kết quả"
          className="flex flex-col gap-2.5 empty:hidden"
        >
          {drafts ? (
            <div
              id={optionId(0)}
              role="option"
              aria-selected={active === 0}
              aria-disabled={working}
              onClick={() => activate(0)}
              onMouseMove={() => !busy.current && setSelected(0)}
              className={cn(
                'flex cursor-pointer flex-col gap-3 rounded-lg bg-brand-100 p-4',
                active === 0 && 'ring-2 ring-brand-300',
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-primary-foreground">
                  <Plus
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={2.6}
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-legacy-body font-bold text-brand-900">
                    Thêm giao dịch
                  </span>
                  <span className="text-small font-semibold text-brand-700">
                    {only
                      ? savesOnEnter || working
                        ? 'Bộ quy tắc đã hiểu câu bạn gõ'
                        : 'Mở Nhập AI để kiểm tra rồi lưu'
                      : `Tách được ${drafts.length} giao dịch, mở Nhập AI để kiểm tra`}
                  </span>
                </span>
                <span
                  role="status"
                  className="inline-flex h-8 shrink-0 items-center rounded-full bg-card px-3 text-small font-bold text-brand-700"
                >
                  {working
                    ? 'Đang lưu…'
                    : savesOnEnter
                      ? '↵ Lưu'
                      : '↵ Kiểm tra'}
                </span>
              </div>
              {only ? (
                <div className="flex flex-wrap gap-1.5 pl-14">
                  <Chip
                    name="Số tiền"
                    value={
                      only.amount === null
                        ? UNREAD
                        : `${only.kind === 'expense' ? '−' : '+'}${formatVnd(only.amount)} ₫`
                    }
                  />
                  <Chip name="Danh mục" value={categoryName(only.categoryId)} />
                  <Chip name="Ví" value={walletName(only.walletId)} />
                  <Chip name="Ngày" value={dayName(only.occurredAt)} />
                </div>
              ) : null}
            </div>
          ) : null}

          {screens.length > 0 ? (
            <div
              role="group"
              aria-label="Đi tới"
              className="flex flex-col gap-2.5"
            >
              <span aria-hidden="true" className={HEADING}>
                ĐI TỚI
              </span>
              {screens.map((screen, index) => row(screen, offset + index))}
            </div>
          ) : null}
          {actions.length > 0 ? (
            <div
              role="group"
              aria-label="Thao tác"
              className="flex flex-col gap-2.5"
            >
              <span aria-hidden="true" className={HEADING}>
                THAO TÁC
              </span>
              {actions.map((action, index) =>
                row(action, offset + screens.length + index),
              )}
            </div>
          ) : null}
        </div>

        {count === 0 ? (
          <p
            role="status"
            className="px-3 py-2 text-body-sm font-semibold text-ink-600"
          >
            {reading.type === 'over-limit'
              ? 'Mỗi lần nhập tối đa 500 ký tự và 20 khoản.'
              : 'Không có kết quả'}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
