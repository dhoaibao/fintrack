import * as ToastPrimitive from '@radix-ui/react-toast';
import { Check, CircleAlert, Sparkle, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

// C-Feedback.dc.html:158-159.
const LIMIT = 3;
const DURATION = 4000;
const UNDO_DURATION = 8000;

type Content = { title: string; description?: string };

export type ToastOptions =
  | (Content & {
      tone?: 'success' | 'ai';
      /** Shows "Hoàn tác" and a countdown over 8 seconds instead of 4. */
      undo?: () => void;
    })
  | (Content & {
      /** Stays until the user handles it, so it needs an action. */
      tone: 'error';
      action: { label: string; onClick: () => void };
    })
  | { tone: 'compact'; title: string };

type Item = ToastOptions & { id: string };

type ToastApi = {
  /** Shows a toast and returns its id. */
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast needs a ToastProvider above it.');
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const lastId = useRef(0);

  const toast = useCallback((options: ToastOptions) => {
    lastId.current += 1;
    const id = String(lastId.current);
    setItems((current) => [...current, { ...options, id }].slice(-LIMIT));
    return id;
  }, []);
  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);
  const api = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext value={api}>
      {children}
      <ToastStack items={items} onClose={dismiss} />
    </ToastContext>
  );
}

function ToastStack({
  items,
  onClose,
}: {
  items: Item[];
  onClose: (id: string) => void;
}) {
  // Radix pauses every toast together, so one flag drives every bar,
  // including the bar of a toast that arrives during a pause.
  const [paused, setPaused] = useState(false);
  // The same flag, readable as soon as Radix changes it.
  const radixPaused = useRef(false);
  const pointer = useRef<{ over: boolean; region?: HTMLElement }>({
    over: false,
  });

  // Toasts must stay still while the pointer is over them or focus is inside,
  // and run otherwise. Radix does not keep to that by itself:
  // - it resumes when focus leaves without looking at the pointer, and when the
  //   window gets focus back without looking at either;
  // - it listens only while a toast is up, so it misses focus that F8 put in
  //   the empty list, and keeps its pause after the last toast goes.
  // So this sets its pause to match where the pointer and focus are. Radix
  // pauses on a pointer move, and resumes on a pointer leave unless focus is
  // inside; either does nothing when it is already so. This returns false while
  // Radix has not followed.
  const syncPause = useCallback(() => {
    const { over, region } = pointer.current;
    if (!region) return true;
    const hold = over || region.contains(document.activeElement);
    region.dispatchEvent(new Event(hold ? 'pointermove' : 'pointerleave'));
    // This event is not the pointer's.
    pointer.current.over = over;
    return radixPaused.current === hold;
  }, []);

  const changePaused = (next: boolean) => {
    radixPaused.current = next;
    setPaused(next);
    // After Radix has finished resuming.
    if (!next) queueMicrotask(syncPause);
  };

  // Radix starts listening a few renders after a toast shows and does not say
  // when, so this tries until Radix follows.
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const syncPauseSoon = useCallback(() => {
    let tries = 20;
    const attempt = () => {
      tries -= 1;
      if (!syncPause() && tries > 0) retry.current = setTimeout(attempt, 10);
    };
    clearTimeout(retry.current);
    retry.current = setTimeout(attempt);
  }, [syncPause]);

  useEffect(() => {
    // An empty list takes no pointer.
    if (items.length === 0) pointer.current.over = false;
    else syncPauseSoon();
    return () => clearTimeout(retry.current);
  }, [items, syncPauseSoon]);

  // The region around the list is where Radix watches the pointer.
  const watchPointer = useCallback(
    (list: HTMLOListElement | null) => {
      const region = list?.parentElement;
      if (!region) return;
      pointer.current.region = region;
      const enter = () => {
        pointer.current.over = true;
      };
      const leave = () => {
        pointer.current.over = false;
      };
      // A toast that appears under a still mouse gets this and no move, which
      // is all Radix looks for. A touch can end without a leave, so it counts
      // only once it moves.
      const appear = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        enter();
        syncPauseSoon();
      };
      region.addEventListener('pointerover', appear);
      region.addEventListener('pointermove', enter);
      region.addEventListener('pointerleave', leave);
      return () => {
        region.removeEventListener('pointerover', appear);
        region.removeEventListener('pointermove', enter);
        region.removeEventListener('pointerleave', leave);
      };
    },
    [syncPauseSoon],
  );

  return (
    <ToastPrimitive.Provider label="Thông báo" swipeDirection="right">
      {items.map((item) => (
        <ToastItem
          key={item.id}
          item={item}
          paused={paused}
          onPausedChange={changePaused}
          onClose={() => onClose(item.id)}
        />
      ))}
      {/*
        Desktop: middle of the bottom edge. Mobile: 104px up, above the bottom
        navigation (S-QuickAdd-Mobile.dc.html:91). It sits over dialogs, so
        while a modal one is open it moves to the top, off its buttons
        (ADR-027). The scroll lock of Radix's overlay marks the body then.
      */}
      <ToastPrimitive.Viewport
        ref={watchPointer}
        label="Thông báo ({hotkey})"
        className="fixed inset-x-4 bottom-26 z-[60] flex flex-col items-center gap-2.5 rounded-lg outline-hidden focus-visible:shadow-button-ring sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[420px] sm:-translate-x-1/2 in-data-scroll-locked:top-4 in-data-scroll-locked:bottom-auto sm:in-data-scroll-locked:top-6 sm:in-data-scroll-locked:bottom-auto"
      />
    </ToastPrimitive.Provider>
  );
}

const SWIPE = 'data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)';

// C-Feedback.dc.html:32-43,152-154. The close button on mobile is for an error
// only: the others close by themselves.
const LEGACY_LOOK = {
  compact:
    'flex h-10 items-center gap-2 rounded-full bg-ink-900 px-4 text-small font-semibold text-card shadow-legacy-overlay outline-hidden focus-visible:shadow-button-ring',
  compactIcon: 'size-4 text-success-border',
  compactStroke: 2.6,
  card: 'relative flex w-full items-center gap-3 overflow-hidden rounded-lg bg-ink-900 py-3 pr-2.5 pl-3 text-card shadow-legacy-overlay outline-hidden focus-visible:shadow-button-ring',
  iconBox: 'flex size-9 shrink-0 items-center justify-center rounded-full',
  tones: {
    success: 'bg-brand-600 text-card',
    ai: 'bg-ink-800 text-brand-300',
    error: 'bg-danger-solid text-card',
  },
  icon: 'size-4.5',
  iconStroke: 2.4,
  column: 'flex min-w-0 flex-1 flex-col gap-px',
  title: 'text-body-sm font-semibold',
  // ink-400, not the canvas ink-500, which is too faint on the dark card
  // (ADR-007).
  description: 'text-small text-ink-400',
  // 44px below lg (mobile nav layout): S-QuickAdd-Mobile.dc.html:90.
  action:
    'inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full bg-ink-800 px-3.5 text-small font-bold outline-hidden focus-visible:shadow-button-ring lg:h-9 lg:px-3',
  close:
    'shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-500 outline-hidden focus-visible:shadow-button-ring',
  closeError: 'inline-flex size-11 lg:size-8',
  closeOther: 'hidden size-8 lg:inline-flex',
  closeIcon: 'size-4',
  closeStroke: 2.4,
  bar: 'absolute bottom-0 left-0 h-[3px] w-full origin-left animate-toast-countdown bg-brand-400',
};

// Boards M-Toasts and FND-07 (ADR-044). They draw no AI tone, compact pill, or
// phone toast: those keep their structure and take the same tokens.
const REDESIGN_LOOK: typeof LEGACY_LOOK = {
  compact:
    'flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-small font-semibold text-text shadow-overlay outline-hidden focus-visible:shadow-halo-button dark:border-border-strong dark:bg-surface-2',
  compactIcon: 'size-3.75 text-success',
  compactStroke: 2,
  card: 'relative flex w-full items-center gap-3 overflow-hidden rounded-notice border border-border bg-surface py-3 pr-3 pl-3.5 text-text shadow-overlay outline-hidden focus-visible:shadow-halo-button dark:border-border-strong dark:bg-surface-2',
  iconBox: 'flex size-7 shrink-0 items-center justify-center rounded-icon-sm',
  tones: {
    success: 'bg-success/14 text-success',
    ai: 'bg-primary/14 text-primary',
    error: 'bg-danger/14 text-danger',
  },
  icon: 'size-3.75',
  iconStroke: 2,
  column: 'flex min-w-0 flex-1 flex-col',
  title: 'text-small font-semibold',
  description: 'text-caption font-medium text-text-muted',
  // Drawn 30px high; below lg its touch area is 44px (ADR-045).
  action:
    'inline-flex h-7.5 shrink-0 cursor-pointer items-center rounded-icon-sm bg-surface-2 px-2.5 text-caption font-bold text-text outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button max-lg:relative max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:-inset-y-1.75 dark:bg-surface-3 dark:hover:brightness-[1.08]',
  close:
    'shrink-0 cursor-pointer items-center justify-center rounded-icon-sm text-text-muted outline-hidden focus-visible:shadow-halo-button',
  // The negative margins keep the card at its drawn height and spacing around
  // a 16px icon, as far as a 44px button below lg allows.
  closeError: '-mx-2 -my-1.75 inline-flex size-11 lg:-mx-1 lg:my-0 lg:size-6',
  closeOther: 'hidden lg:-mx-1 lg:inline-flex lg:size-6',
  closeIcon: 'size-4',
  closeStroke: 2,
  bar: 'absolute bottom-0 left-0 h-0.5 w-full origin-left animate-toast-countdown bg-primary',
};

// When a toast with focus closes, Radix moves focus to the list, and focus
// there keeps the other toasts paused. A pointer shows no focus, so nobody
// would know why, and the toast lets go of it first. After a key, which counts
// no clicks, a keyboard user keeps their place in the list.
function releaseFocus(toast: Element) {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && toast.contains(focused)) focused.blur();
}

function releaseAfterClick(event: MouseEvent<HTMLElement>) {
  if (event.detail > 0) releaseFocus(event.currentTarget);
}

function ToastItem({
  item,
  paused,
  onPausedChange,
  onClose,
}: {
  item: Item;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  onClose: () => void;
}) {
  // A toast renders under its provider, so the scope is the provider's.
  const look = useRedesign() ? REDESIGN_LOOK : LEGACY_LOOK;
  const duration =
    item.tone === 'error'
      ? Infinity
      : 'undo' in item && item.undo
        ? UNDO_DURATION
        : DURATION;
  // A toast removed from code, by dismiss() or by a fourth one, skips the way
  // Radix closes one. Focus would vanish with it and leave the others paused,
  // so it goes to the list first, as Radix does.
  const element = useRef<HTMLLIElement>(null);
  // Radix suppresses the click after a swipe via a once-only listener on the
  // toast li, so props.onClick still runs while Radix skips onClose; a touch
  // drag can also leave that listener behind for the next activation.
  const swiped = useRef(false);
  const swipeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clearSwipe = useCallback(() => {
    clearTimeout(swipeTimer.current);
    swiped.current = false;
  }, []);
  const markSwiped = () => {
    clearTimeout(swipeTimer.current);
    swiped.current = true;
    // Only a pointer click from the same release belongs to the swipe; later
    // assistive-tech clicks without pointerdown must still run.
    swipeTimer.current = setTimeout(() => {
      swiped.current = false;
    }, 0);
  };
  useLayoutEffect(
    () => () => {
      clearTimeout(swipeTimer.current);
      const toast = element.current;
      if (toast?.contains(document.activeElement)) toast.parentElement?.focus();
    },
    [],
  );
  const shared = {
    ref: element,
    duration,
    onOpenChange: (open: boolean) => {
      if (!open) onClose();
    },
    onPause: () => onPausedChange(true),
    onResume: () => onPausedChange(false),
    // A modal overlay opened after the toast turns its pointer input off, and
    // a click then goes through to the button under it. This overrides Radix.
    style: { pointerEvents: 'auto' as const },
    onPointerDown: clearSwipe,
    onKeyDown: clearSwipe,
    onSwipeCancel: markSwiped,
    onSwipeEnd: (event: { currentTarget: EventTarget & Element }) => {
      markSwiped();
      releaseFocus(event.currentTarget);
    },
  };

  if (item.tone === 'compact') {
    return (
      <ToastPrimitive.Root {...shared} className={cn(look.compact, SWIPE)}>
        <Check
          aria-hidden="true"
          className={look.compactIcon}
          strokeWidth={look.compactStroke}
        />
        <ToastPrimitive.Title data-toast-title="">
          {item.title}
        </ToastPrimitive.Title>
      </ToastPrimitive.Root>
    );
  }

  const error = item.tone === 'error';
  const action =
    item.tone === 'error'
      ? item.action
      : item.undo
        ? { label: 'Hoàn tác', onClick: item.undo }
        : null;

  return (
    <ToastPrimitive.Root {...shared} className={cn(look.card, SWIPE)}>
      <ToneIcon tone={item.tone ?? 'success'} look={look} />
      <div className={look.column}>
        <ToastPrimitive.Title data-toast-title="" className={look.title}>
          {item.title}
        </ToastPrimitive.Title>
        {item.description ? (
          <ToastPrimitive.Description className={look.description}>
            {item.description}
          </ToastPrimitive.Description>
        ) : null}
      </div>
      {action ? (
        <ToastPrimitive.Action
          altText={action.label}
          onClick={(event) => {
            releaseAfterClick(event);
            if (swiped.current && event.detail > 0) {
              clearSwipe();
              return;
            }
            clearSwipe();
            action.onClick();
            if (event.defaultPrevented) onClose();
          }}
          className={look.action}
        >
          {action.label}
        </ToastPrimitive.Action>
      ) : null}
      <ToastPrimitive.Close
        aria-label="Đóng"
        onClick={(event) => {
          releaseAfterClick(event);
          if (swiped.current && event.detail > 0) {
            clearSwipe();
            return;
          }
          clearSwipe();
          if (event.defaultPrevented) onClose();
        }}
        className={cn(look.close, error ? look.closeError : look.closeOther)}
      >
        <X
          aria-hidden="true"
          className={look.closeIcon}
          strokeWidth={look.closeStroke}
        />
      </ToastPrimitive.Close>
      {duration === UNDO_DURATION ? (
        <span
          aria-hidden="true"
          className={look.bar}
          style={{
            animationDuration: `${duration}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      ) : null}
    </ToastPrimitive.Root>
  );
}

const TONES = { success: Check, ai: Sparkle, error: CircleAlert } as const;

function ToneIcon({
  tone,
  look,
}: {
  tone: keyof typeof TONES;
  look: typeof LEGACY_LOOK;
}) {
  const Icon = TONES[tone];

  return (
    <span
      aria-hidden="true"
      data-toast-icon=""
      className={cn(look.iconBox, look.tones[tone])}
    >
      <Icon className={look.icon} strokeWidth={look.iconStroke} />
    </span>
  );
}
