import {
  act,
  fireEvent,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from './dialog.js';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from './sheet.js';
import { ToastProvider, useToast, type ToastOptions } from './toast.js';

const classes = (element: Element) => element.className.split(' ');

const setup = () =>
  renderHook(useToast, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <button type="button">Ngoài toast</button>
        {children}
      </ToastProvider>
    ),
  }).result;

let api: ReturnType<typeof setup>;

beforeEach(() => {
  vi.useFakeTimers();
  api = setup();
});

afterEach(() => {
  vi.useRealTimers();
});

const show = (options: ToastOptions) => {
  let id = '';
  act(() => {
    id = api.current.toast(options);
  });
  // In a browser, the stack sets Radix's pause right after a toast shows.
  // Left waiting, that would run later and hide what a test is about.
  act(() => void vi.advanceTimersByTime(0));
  return id;
};
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

const region = () => screen.getByRole('region', { name: 'Thông báo (F8)' });
const toasts = () => within(region()).queryAllByRole('listitem');
const titles = () =>
  toasts().map(
    (toast) => toast.querySelector('[data-toast-title]')!.textContent,
  );
const button = (name: string) =>
  within(region()).getByRole<HTMLButtonElement>('button', { name });
const bar = () =>
  region().querySelector<HTMLElement>('.animate-toast-countdown');

const hover = () => act(() => void fireEvent.pointerMove(toasts()[0]!));
const unhover = () => act(() => void fireEvent.pointerLeave(region()));

const undoToast = (undo = vi.fn()) => {
  show({ title: 'Đã xóa 4 giao dịch', undo });
  return undo;
};

describe('Toast', () => {
  it('closes a plain toast after 4 seconds', () => {
    show({ title: 'Đã lưu', description: 'Ví Tiền mặt' });

    expect(region().textContent).toContain('Ví Tiền mặt');
    expect(bar()).toBeNull();
    wait(3999);
    expect(titles()).toEqual(['Đã lưu']);
    wait(1);
    expect(titles()).toEqual([]);
  });

  it('gives an undo toast 8 seconds and a countdown bar', () => {
    const undo = undoToast();

    expect(button('Hoàn tác')).toBeDefined();
    expect(bar()?.style.animationDuration).toBe('8000ms');
    expect(bar()?.style.animationPlayState).toBe('running');
    expect(bar()?.getAttribute('aria-hidden')).toBe('true');
    wait(7999);
    expect(toasts()).toHaveLength(1);
    wait(1);
    expect(toasts()).toHaveLength(0);
    expect(undo).not.toHaveBeenCalled();
  });

  it('undoes once and closes', () => {
    const undo = undoToast();

    act(() => button('Hoàn tác').click());

    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('keeps an error until its action is used', () => {
    const retry = vi.fn();
    show({
      tone: 'error',
      title: 'Không kết nối được Claude',
      action: { label: 'Thử lại', onClick: retry },
    });

    wait(60_000);
    expect(toasts()).toHaveLength(1);
    expect(bar()).toBeNull();

    act(() => button('Thử lại').click());
    expect(retry).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('does not accept an error without an action', () => {
    // @ts-expect-error An error toast needs an action.
    const options: ToastOptions = { tone: 'error', title: 'Lỗi' };

    expect(options.tone).toBe('error');
  });

  it('pauses the timer and the bar while the pointer is over it', () => {
    undoToast();
    wait(2000);

    hover();
    wait(18_000);
    expect(toasts()).toHaveLength(1);
    expect(bar()?.style.animationPlayState).toBe('paused');

    unhover();
    expect(bar()?.style.animationPlayState).toBe('running');
    wait(5999);
    expect(toasts()).toHaveLength(1);
    wait(1);
    expect(toasts()).toHaveLength(0);
  });

  // The browser tells a still pointer about a new toast without any move.
  it.each(['mouse', 'pen'])(
    'holds a toast that appears under a still %s pointer',
    (pointerType) => {
      undoToast();

      act(() => void fireEvent.pointerOver(toasts()[0]!, { pointerType }));
      wait(20_000);

      expect(toasts()).toHaveLength(1);
      expect(bar()?.style.animationPlayState).toBe('paused');
      unhover();
      expect(bar()?.style.animationPlayState).toBe('running');
      wait(8000);
      expect(toasts()).toHaveLength(0);
    },
  );

  // A touch can end without a leave, which would hold the toasts for good.
  it('does not take a touch landing on a toast for a resting pointer', () => {
    undoToast();

    act(
      () => void fireEvent.pointerOver(toasts()[0]!, { pointerType: 'touch' }),
    );
    wait(8000);

    expect(toasts()).toHaveLength(0);
  });

  it('pauses while focus is inside and resumes when it leaves', () => {
    undoToast();
    wait(2000);

    act(() => button('Hoàn tác').focus());
    wait(18_000);
    expect(toasts()).toHaveLength(1);
    expect(bar()?.style.animationPlayState).toBe('paused');

    act(() => screen.getByRole('button', { name: 'Ngoài toast' }).focus());
    expect(bar()?.style.animationPlayState).toBe('running');
    wait(6000);
    expect(toasts()).toHaveLength(0);
  });

  it('stays paused when the pointer leaves but focus is inside', () => {
    undoToast();
    hover();
    act(() => button('Hoàn tác').focus());

    unhover();
    wait(20_000);

    expect(toasts()).toHaveLength(1);
  });

  // Pauses the toasts again, which follows a resume in a microtask.
  const settle = () => act(async () => {});

  // Radix resumes on these two without looking at the pointer.
  it.each([
    [
      'focus leaves the toast',
      () => {
        act(() => button('Hoàn tác').focus());
        act(() => screen.getByRole('button', { name: 'Ngoài toast' }).focus());
      },
    ],
    [
      'the window gets focus back',
      () => {
        act(() => void fireEvent.blur(window));
        act(() => void fireEvent.focus(window));
      },
    ],
  ])('stays paused under the pointer when %s', async (_what, happen) => {
    undoToast();
    hover();

    happen();
    await settle();
    wait(20_000);

    expect(toasts()).toHaveLength(1);
    expect(bar()?.style.animationPlayState).toBe('paused');
    unhover();
    await settle();
    expect(bar()?.style.animationPlayState).toBe('running');
    wait(8000);
    expect(toasts()).toHaveLength(0);
  });

  const leaveByFocus = () =>
    act(() => screen.getByRole('button', { name: 'Ngoài toast' }).focus());

  it('stays paused when the window gets focus back and focus is inside', async () => {
    undoToast();
    act(() => button('Hoàn tác').focus());

    act(() => void fireEvent.blur(window));
    act(() => void fireEvent.focus(window));
    await settle();
    wait(20_000);
    expect(toasts()).toHaveLength(1);
    expect(bar()?.style.animationPlayState).toBe('paused');

    leaveByFocus();
    await settle();
    wait(8000);
    expect(toasts()).toHaveLength(0);
  });

  // F8 reaches the list before any toast, while Radix is not listening yet.
  it('holds the first toast when focus is already in the list', async () => {
    act(() => region().querySelector('ol')!.focus());

    undoToast();
    wait(20_000);
    expect(toasts()).toHaveLength(1);
    expect(bar()?.style.animationPlayState).toBe('paused');

    leaveByFocus();
    await settle();
    wait(8000);
    expect(toasts()).toHaveLength(0);
  });

  it('keeps a keyboard user in the list after the last toast goes', async () => {
    undoToast();

    activate(button('Hoàn tác'), 0);
    expect(toasts()).toHaveLength(0);
    expect(region().contains(document.activeElement)).toBe(true);

    show({ title: 'Đã lưu' });
    wait(20_000);
    expect(titles()).toEqual(['Đã lưu']);

    leaveByFocus();
    await settle();
    wait(4000);
    expect(toasts()).toHaveLength(0);
  });

  // Neither goes through the way Radix closes a toast.
  it.each([
    ['dismissed', (id: string) => act(() => api.current.dismiss(id))],
    [
      'dropped for a fourth',
      () => {
        for (const title of ['Ba', 'Bốn']) show({ title });
      },
    ],
  ])(
    'keeps focus in the list when a focused toast is %s',
    async (_how, remove) => {
      const id = show({ title: 'Một', undo: vi.fn() });
      show({ title: 'Hai' });
      act(() => button('Hoàn tác').focus());

      remove(id);
      await settle();
      expect(titles()).not.toContain('Một');
      expect(region().contains(document.activeElement)).toBe(true);

      leaveByFocus();
      await settle();
      wait(4000);
      expect(toasts()).toHaveLength(0);
    },
  );

  it('holds a toast that arrives during a pause, bar included', () => {
    undoToast();
    hover();

    undoToast();
    const bars = () => [
      ...region().querySelectorAll<HTMLElement>('.animate-toast-countdown'),
    ];
    expect(bars().map((one) => one.style.animationPlayState)).toEqual([
      'paused',
      'paused',
    ]);
    wait(20_000);
    expect(toasts()).toHaveLength(2);

    unhover();
    wait(8000);
    expect(toasts()).toHaveLength(0);
  });

  // A press focuses a button, and `detail` counts the clicks: 0 for a key.
  const activate = (target: HTMLElement, detail: 0 | 1) =>
    act(() => {
      target.focus();
      fireEvent.click(target, { detail });
    });

  it.each(['Đóng', 'Hoàn tác'])(
    'runs the other toasts again once the pointer that used %s leaves',
    async (name) => {
      undoToast();
      show({ title: 'Đã lưu' });
      hover();

      activate(within(toasts()[0]!).getByRole('button', { name }), 1);
      await settle();
      wait(20_000);
      expect(titles()).toEqual(['Đã lưu']);

      unhover();
      await settle();
      wait(4000);
      expect(toasts()).toHaveLength(0);
    },
  );

  it('keeps a keyboard user in the list, and the other toasts paused', () => {
    undoToast();
    show({ title: 'Đã lưu' });

    activate(button('Hoàn tác'), 0);

    expect(region().contains(document.activeElement)).toBe(true);
    wait(20_000);
    expect(titles()).toEqual(['Đã lưu']);
  });

  // Radix keeps its pause flag when the last toast goes while it is paused.
  it.each([
    ['the close button', () => button('Đóng').click()],
    ['Hoàn tác', () => button('Hoàn tác').click()],
  ])(
    'still times the next toast after the last one left with %s under the pointer',
    (_way, leave) => {
      undoToast();
      hover();
      act(() => {
        leave();
      });
      expect(toasts()).toHaveLength(0);

      show({ title: 'Đã lưu' });
      wait(4000);

      expect(toasts()).toHaveLength(0);
    },
  );

  it('still times the next toast after a paused one is dismissed', () => {
    const id = show({ title: 'Đang phân tích bằng AI…', tone: 'ai' });
    hover();
    act(() => api.current.dismiss(id));

    show({ title: 'Đã lưu' });
    wait(4000);

    expect(toasts()).toHaveLength(0);
  });

  it('shows at most 3, dropping the oldest, with the newest last', () => {
    for (const title of ['Một', 'Hai', 'Ba', 'Bốn']) show({ title });

    expect(titles()).toEqual(['Hai', 'Ba', 'Bốn']);
  });

  it.each([
    ['success', 'bg-brand-600'],
    ['ai', 'bg-ink-800'],
  ] as const)('marks the %s tone with %s', (tone, fill) => {
    show({ tone, title: 'Xong' });

    expect(classes(toasts()[0]!.querySelector('[data-toast-icon]')!)).toContain(
      fill,
    );
  });

  it('draws the dark card with a readable second line', () => {
    show({ title: 'Đã lưu', description: 'Ví Tiền mặt' });

    expect(classes(toasts()[0]!)).toEqual(
      expect.arrayContaining([
        'bg-ink-900',
        'rounded-lg',
        'shadow-legacy-overlay',
      ]),
    );
    expect(classes(within(toasts()[0]!).getByText('Ví Tiền mặt'))).toContain(
      'text-ink-400',
    );
  });

  it('hides the close button below lg on a toast that closes itself', () => {
    undoToast();

    expect(classes(button('Đóng'))).toEqual(
      expect.arrayContaining(['hidden', 'lg:inline-flex', 'size-8']),
    );
    expect(classes(button('Hoàn tác'))).toEqual(
      expect.arrayContaining(['h-11', 'lg:h-9']),
    );
  });

  it('keeps a 44px close button on an error below lg', () => {
    show({
      tone: 'error',
      title: 'Lỗi',
      action: { label: 'Thử lại', onClick: vi.fn() },
    });

    expect(classes(button('Đóng'))).toEqual(
      expect.arrayContaining(['inline-flex', 'size-11', 'lg:size-8']),
    );
    expect(classes(button('Đóng'))).not.toContain('hidden');
    expect(classes(toasts()[0]!.querySelector('[data-toast-icon]')!)).toContain(
      'bg-danger-solid',
    );
    act(() => button('Đóng').click());
    expect(toasts()).toHaveLength(0);
  });

  it('shows a compact pill without buttons for 4 seconds', () => {
    show({ tone: 'compact', title: 'Đã sao chép số tài khoản' });

    expect(classes(toasts()[0]!)).toEqual(
      expect.arrayContaining(['rounded-full', 'h-10']),
    );
    expect(within(toasts()[0]!).queryByRole('button')).toBeNull();
    wait(4000);
    expect(toasts()).toHaveLength(0);
  });
});

describe('Toast over a modal overlay', () => {
  it('moves to the top while the body is marked as locked (ADR-027)', () => {
    show({ title: 'Đã lưu' });

    // The browser test measures where these put it.
    expect(classes(region().querySelector('ol')!)).toEqual(
      expect.arrayContaining([
        'in-data-scroll-locked:top-4',
        'in-data-scroll-locked:bottom-auto',
        'sm:in-data-scroll-locked:top-6',
        'sm:in-data-scroll-locked:bottom-auto',
      ]),
    );
  });

  // The place of the toasts hangs on this mark, which react-remove-scroll-bar
  // sets below Radix. An upgrade that drops it has to fail here.
  it('finds the body marked while a sheet or a dialog over it is open', () => {
    const locked = () => document.body.getAttribute('data-scroll-locked');
    const overlays = renderHook(() => null, {
      wrapper: () => (
        <Sheet>
          <SheetTrigger>Mở sheet</SheetTrigger>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Sửa giao dịch</SheetTitle>
            <Dialog>
              <DialogTrigger>Mở hộp thoại</DialogTrigger>
              <DialogContent aria-describedby={undefined}>
                <DialogTitle>Xóa?</DialogTitle>
                <DialogClose>Đóng hộp thoại</DialogClose>
              </DialogContent>
            </Dialog>
            <SheetClose>Đóng sheet</SheetClose>
          </SheetContent>
        </Sheet>
      ),
    });
    const press = (name: string) => {
      act(() => screen.getByRole('button', { name }).click());
      wait(0);
    };

    expect(locked()).toBeNull();
    press('Mở sheet');
    expect(locked()).toBe('1');
    press('Mở hộp thoại');
    expect(locked()).toBe('2');
    press('Đóng hộp thoại');
    expect(locked()).toBe('1');
    press('Đóng sheet');
    expect(locked()).toBeNull();
    overlays.unmount();
  });

  // Radix turns pointer input off below a modal overlay, on a toast shown
  // before it too. A click then goes through to the button under the toast.
  it.each(['before', 'after'] as const)(
    'can be used when shown %s a sheet opens, which stays open',
    (when) => {
      const undo = vi.fn();
      const onOpenChange = vi.fn();
      const { result } = renderHook(useToast, {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ToastProvider>
            <Sheet onOpenChange={onOpenChange}>
              <SheetTrigger>Mở sheet</SheetTrigger>
              <SheetContent aria-describedby={undefined}>
                <SheetTitle>Sửa giao dịch</SheetTitle>
              </SheetContent>
            </Sheet>
            {children}
          </ToastProvider>
        ),
      });
      const raise = () =>
        act(() => {
          result.current.toast({ title: 'Đã lưu', undo });
        });
      if (when === 'before') raise();
      act(() => screen.getByRole('button', { name: 'Mở sheet' }).click());
      if (when === 'after') raise();
      // The overlay listens for outside presses from the next tick.
      wait(0);

      const action = screen.getByText('Hoàn tác');
      expect(document.body.style.pointerEvents).toBe('none');
      expect(action.closest('li')!.style.pointerEvents).toBe('auto');

      act(() => {
        fireEvent.pointerDown(action);
        fireEvent.click(action);
      });
      wait(0);
      expect(undo).toHaveBeenCalledOnce();
      expect(onOpenChange.mock.calls).toEqual([[true]]);
    },
  );
});

// act() runs every effect before any timer, which hides an order that only
// goes wrong on React's own schedule.
describe('Toast outside act()', () => {
  const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const rendered = () => new Promise((resolve) => setTimeout(resolve, 100));
  // The pause follows Radix on timers of its own, so a busy machine can need
  // longer than one fixed wait.
  const paused = () =>
    vi.waitFor(() => expect(bar()?.style.animationPlayState).toBe('paused'));

  beforeEach(() => {
    vi.useRealTimers();
    globals.IS_REACT_ACT_ENVIRONMENT = false;
  });
  afterEach(() => {
    globals.IS_REACT_ACT_ENVIRONMENT = true;
  });

  it('holds the first toast when focus is already in the list', async () => {
    region().querySelector('ol')!.focus();

    api.current.toast({ title: 'Đã lưu', undo: vi.fn() });

    await paused();
  });

  it('runs the next toast after the last one left while paused', async () => {
    const id = api.current.toast({ title: 'Đã lưu', undo: vi.fn() });
    await rendered();
    region().dispatchEvent(new Event('pointermove', { bubbles: true }));
    await paused();
    api.current.dismiss(id);
    await rendered();

    api.current.toast({ title: 'Đã lưu tiếp', undo: vi.fn() });
    await rendered();

    expect(bar()?.style.animationPlayState).toBe('running');
  });
});

describe('Toast swipe', () => {
  const saved = new Map<string, PropertyDescriptor | undefined>();

  beforeEach(() => {
    for (const method of [
      'setPointerCapture',
      'hasPointerCapture',
      'releasePointerCapture',
    ] as const) {
      saved.set(
        method,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, method),
      );
    }
    const captured = new Set<number>();
    Object.defineProperties(HTMLElement.prototype, {
      setPointerCapture: {
        configurable: true,
        value: (id: number) => captured.add(id),
      },
      hasPointerCapture: {
        configurable: true,
        value: (id: number) => captured.has(id),
      },
      releasePointerCapture: {
        configurable: true,
        value: (id: number) => captured.delete(id),
      },
    });
  });

  afterEach(() => {
    for (const [method, descriptor] of saved) {
      if (descriptor) {
        Object.defineProperty(HTMLElement.prototype, method, descriptor);
      } else {
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[
          method
        ];
      }
    }
    saved.clear();
  });

  const swipe = (
    target: HTMLElement,
    distance: number,
    pointerType: 'mouse' | 'touch',
    clickFollows: boolean,
  ) => {
    act(() => {
      fireEvent.pointerDown(target, {
        button: 0,
        clientX: 0,
        clientY: 0,
        pointerId: 1,
        pointerType,
      });
      fireEvent.pointerMove(target, {
        clientX: 15,
        clientY: 0,
        pointerId: 1,
        pointerType,
      });
      fireEvent.pointerMove(target, {
        clientX: distance,
        clientY: 0,
        pointerId: 1,
        pointerType,
      });
      fireEvent.pointerUp(target, {
        clientX: distance,
        clientY: 0,
        pointerId: 1,
        pointerType,
      });
      if (clickFollows) {
        fireEvent.click(target, { detail: 1 });
      }
    });
  };

  const tap = (target: HTMLElement) => {
    act(() => {
      fireEvent.pointerDown(target, {
        button: 0,
        pointerId: 2,
        pointerType: 'touch',
      });
      fireEvent.pointerUp(target, {
        button: 0,
        pointerId: 2,
        pointerType: 'touch',
      });
      fireEvent.click(target, { detail: 1 });
    });
  };

  it('ignores the click of a called-off mouse swipe on Hoàn tác, then allows a plain click', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 30, 'mouse', true);
    expect(undo).not.toHaveBeenCalled();
    expect(toasts()).toHaveLength(1);

    tap(button('Hoàn tác'));
    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('ignores the click of a called-off mouse swipe on an error action, then allows a plain click', () => {
    const retry = vi.fn();
    show({
      tone: 'error',
      title: 'Không kết nối được Claude',
      action: { label: 'Thử lại', onClick: retry },
    });

    swipe(button('Thử lại'), 30, 'mouse', true);
    expect(retry).not.toHaveBeenCalled();
    expect(toasts()).toHaveLength(1);

    tap(button('Thử lại'));
    expect(retry).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('dismisses without running undo when a mouse swipe passes the threshold on Hoàn tác', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 60, 'mouse', true);

    expect(undo).not.toHaveBeenCalled();
    expect(toasts()).toHaveLength(0);
  });

  it('runs undo once and closes on a real tap after a called-off touch swipe with no click', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 30, 'touch', false);
    expect(undo).not.toHaveBeenCalled();
    expect(toasts()).toHaveLength(1);

    tap(button('Hoàn tác'));
    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('closes on a real tap on Đóng after a called-off touch swipe with no click', () => {
    undoToast();

    swipe(button('Đóng'), 30, 'touch', false);
    expect(toasts()).toHaveLength(1);

    tap(button('Đóng'));
    expect(toasts()).toHaveLength(0);
  });

  it('runs undo once, closes, and keeps focus in the list on Enter after a called-off touch swipe', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 30, 'touch', false);
    const action = button('Hoàn tác');
    act(() => {
      action.focus();
      fireEvent.keyDown(action, { key: 'Enter' });
      fireEvent.click(action, { detail: 0 });
    });

    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(region().querySelector('ol'));
  });

  it('closes and keeps focus in the list on Enter on Đóng after a called-off touch swipe', () => {
    undoToast();

    swipe(button('Đóng'), 30, 'touch', false);
    const close = button('Đóng');
    act(() => {
      close.focus();
      fireEvent.keyDown(close, { key: 'Enter' });
      fireEvent.click(close, { detail: 0 });
    });

    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(region().querySelector('ol'));
  });

  it('runs Hoàn tác once, closes, and keeps focus in the list on a non-pointer .click() after a called-off touch swipe', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 30, 'touch', false);
    const action = button('Hoàn tác');
    act(() => {
      action.focus();
      action.click();
    });

    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(region().querySelector('ol'));
  });

  it('runs Thử lại once and closes on a non-pointer .click() after a called-off touch swipe', () => {
    const retry = vi.fn();
    show({
      tone: 'error',
      title: 'Không kết nối được Claude',
      action: { label: 'Thử lại', onClick: retry },
    });

    swipe(button('Thử lại'), 30, 'touch', false);
    act(() => button('Thử lại').click());

    expect(retry).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it('closes and keeps focus in the list on a non-pointer .click() on Đóng after a called-off touch swipe', () => {
    undoToast();

    swipe(button('Đóng'), 30, 'touch', false);
    const close = button('Đóng');
    act(() => {
      close.focus();
      close.click();
    });

    expect(toasts()).toHaveLength(0);
    expect(document.activeElement).toBe(region().querySelector('ol'));
  });

  it('allows a later click with detail 1 and no pointerdown after a called-off touch swipe', () => {
    const undo = undoToast();

    swipe(button('Hoàn tác'), 30, 'touch', false);
    wait(0);
    act(() => void fireEvent.click(button('Hoàn tác'), { detail: 1 }));

    expect(undo).toHaveBeenCalledOnce();
    expect(toasts()).toHaveLength(0);
  });

  it.each(['Hoàn tác', 'Thử lại', 'Đóng'] as const)(
    'releases pointer focus on %s after a called-off mouse swipe so another toast resumes',
    (label) => {
      const action = vi.fn();
      if (label === 'Thử lại') {
        show({
          tone: 'error',
          title: 'Lỗi',
          action: { label: 'Thử lại', onClick: action },
        });
        undoToast();
      } else {
        undoToast(action);
        show({ title: 'Thông báo thứ hai', undo: vi.fn() });
      }

      const target = within(toasts()[0]!).getByRole('button', { name: label });
      act(() => target.focus());
      swipe(target, 30, 'mouse', true);
      expect(action).not.toHaveBeenCalled();
      expect(toasts()).toHaveLength(2);
      expect(toasts()[0]!.contains(document.activeElement)).toBe(false);

      unhover();
      wait(0);
      expect(bar()?.style.animationPlayState).toBe('running');
      wait(8000);
      expect(titles()).toEqual(label === 'Thử lại' ? ['Lỗi'] : []);
    },
  );
});

describe('useToast', () => {
  it('needs a ToastProvider', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(useToast)).toThrow('ToastProvider');

    quiet.mockRestore();
  });
});
