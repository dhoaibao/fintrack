import {
  debtsViewSchema,
  notificationListSchema,
  type NotificationList,
  type NotificationSetting,
} from '@fintrack/shared';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { id, sampleView } from '../debts/test-data.js';
import { createAppRouter } from '../routes.js';

const session = { emailVerified: true };
const resend = vi.hoisted(() => vi.fn());

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: {
        user: {
          id: 'u1',
          name: 'Minh Anh',
          email: 'a@example.com',
          emailVerified: session.emailVerified,
        },
      },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: resend,
  },
}));

const WS_ID = id(100);

const sample = (): NotificationList => ({
  notifications: [
    {
      id: id(1),
      payload: {
        type: 'debt_due',
        debtId: id(601),
        debtName: 'Thẻ VIB',
        kind: 'credit_card',
        dueOn: '2026-12-05',
        amount: 6_420_000n,
      },
      createdAt: '2026-12-02T01:00:00.000Z',
      read: false,
    },
    {
      id: id(2),
      payload: {
        type: 'jar_alert',
        bucketName: 'Thiết yếu',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        spent: 15_840_000n,
        limit: 17_600_000n,
        percent: 90,
      },
      createdAt: '2026-11-28T10:30:00.000Z',
      read: true,
    },
  ],
  unread: 1,
});

const allOn: NotificationSetting[] = [
  { type: 'jar_alert', inApp: true, email: true },
  { type: 'debt_due', inApp: true, email: false },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Server {
  list: NotificationList;
  settings: NotificationSetting[];
  listFails: boolean;
  /** While set, these reads never answer. */
  listHangs: boolean;
  settingsHang: boolean;
  /** The next settings read waits, and `heldRead` answers it. */
  holdRead: boolean;
  heldRead: ((response: Response) => void) | null;
  /** While set, a settings write answers this. */
  writeAnswer: (() => Response | Promise<Response>) | null;
  writes: { method: string; path: string; body: unknown }[];
}

function open(
  options: Partial<Server> & { path?: string; phone?: boolean } = {},
) {
  const server: Server = {
    list: sample(),
    settings: allOn,
    listFails: false,
    listHangs: false,
    settingsHang: false,
    holdRead: false,
    heldRead: null,
    writeAnswer: null,
    writes: [],
    ...options,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      const path = url.replace(`/api/workspaces/${WS_ID}`, '');
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
      if (method !== 'GET') server.writes.push({ method, path, body });
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              monthStartDay: 1,
              role: 'owner',
            },
          ],
        });
      }
      if (path === '/notifications' || path === '/notifications/read') {
        if (server.listHangs) return new Promise<Response>(() => {});
        if (server.listFails) {
          return json({ code: 'INTERNAL_ERROR', message: 'no' }, 500);
        }
        if (method === 'POST') {
          server.list = {
            notifications: server.list.notifications.map((row) => ({
              ...row,
              read: true,
            })),
            unread: 0,
          };
        }
        return json(z.encode(notificationListSchema, server.list));
      }
      if (path.startsWith('/notification-settings')) {
        if (method === 'PUT') {
          if (server.writeAnswer) return server.writeAnswer();
          const type = path.split('/').at(-1);
          server.settings = server.settings.map((setting) =>
            setting.type === type ? { ...setting, ...body } : setting,
          );
        }
        if (server.settingsHang) return new Promise<Response>(() => {});
        if (method === 'GET' && server.holdRead) {
          server.holdRead = false;
          return new Promise<Response>((resolve) => {
            server.heldRead = resolve;
          });
        }
        return json({ settings: server.settings });
      }
      if (path === '/debts') {
        return json(z.encode(debtsViewSchema, sampleView()));
      }
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  if (options.phone) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      // The screens ask for 1023px, the shell for 767px (ADR-047).
      matches: query.startsWith('(max-width:'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  // From 768px the overview draws the bell; on a phone the debts do.
  const stand = options.phone ? '/debts' : '/';
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [options.path ?? stand] }),
  );
  render(
    <App
      router={router}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  return { server, router, user };
}

const bell = (name: string) => screen.findByRole('button', { name });
const dialog = () => screen.findByRole('dialog', { name: 'Thông báo' });
const list = async () =>
  within(await dialog()).findByRole('list', { name: 'Thông báo' });

beforeEach(() => {
  session.emailVerified = true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-02T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the bell (AC-1)', () => {
  it.each([false, true])(
    'counts what is unread on the bell of the shell (phone: %s)',
    async (phone) => {
      open({ phone });

      const button = await bell('Thông báo, 1 chưa đọc');

      expect(button.querySelector('.bg-warning')).toBeTruthy();
    },
  );

  it('shows no dot when everything is read', async () => {
    open({ list: { notifications: [], unread: 0 } });

    const button = await bell('Thông báo');

    expect(button.querySelector('.bg-warning')).toBeNull();
  });
});

describe('the list (AC-2, AC-3)', () => {
  it.each([false, true])(
    'lists the rows and marks them read once (phone: %s)',
    async (phone) => {
      const { server, user } = open({ phone });
      await user.click(await bell('Thông báo, 1 chưa đọc'));

      const rows = within(await list()).getAllByRole('listitem');
      expect(rows.map((row) => row.textContent)).toEqual([
        'Thẻ VIB đến hạn 05/12Trả đủ 6.420.000 ₫ để không bị tính lãi.Hôm nay · 08:00Chưa đọc',
        'Lọ Thiết yếu đã dùng 90%Đã chi 15.840.000 ₫ / 17.600.000 ₫ trong kỳ 01/11–30/11.28/11 · 17:30',
      ]);
      await waitFor(() =>
        expect(server.writes).toEqual([
          { method: 'POST', path: '/notifications/read', body: undefined },
        ]),
      );
      // The dot goes, and the mark stays while the list is open.
      await waitFor(() =>
        expect(
          screen.queryByRole('button', {
            name: 'Thông báo, 1 chưa đọc',
            hidden: true,
          }),
        ).toBeNull(),
      );
      expect(rows[0]!.textContent).toContain('Chưa đọc');

      await user.keyboard('{Escape}');
      await user.click(await bell('Thông báo'));
      const again = within(await list()).getAllByRole('listitem');
      await waitFor(() =>
        expect(again[0]!.textContent).not.toContain('Chưa đọc'),
      );
      expect(server.writes).toHaveLength(1);
    },
  );

  it('shows a labelled skeleton while the first read is on its way (R1-2)', async () => {
    const { user } = open({ listHangs: true });
    await user.click(await bell('Thông báo'));

    expect(
      await within(await dialog()).findByRole('status', {
        name: 'Đang tải thông báo',
      }),
    ).toBeTruthy();
  });

  it('marks cached unread rows from the first moment (R1-3)', async () => {
    const { server, user } = open();
    const button = await bell('Thông báo, 1 chưa đọc');
    // The read of the opening never answers: only the cache can draw.
    server.listHangs = true;
    await user.click(button);

    const rows = within(await list()).getAllByRole('listitem');

    expect(rows[0]!.textContent).toContain('Chưa đọc');
    expect(rows[1]!.textContent).not.toContain('Chưa đọc');
  });

  it('says when there is nothing', async () => {
    const { server, user } = open({ list: { notifications: [], unread: 0 } });
    await user.click(await bell('Thông báo'));

    expect(
      await within(await dialog()).findByText('Không có thông báo'),
    ).toBeTruthy();
    const shown = within(await dialog());
    expect(
      shown.getByRole<HTMLButtonElement>('button', { name: /^Chưa đọc\s*0$/ })
        .disabled,
    ).toBe(true);
    expect(server.writes).toEqual([]);
  });

  it('shows a failed read with a way to try again', async () => {
    const { server, user } = open({ listFails: true });
    await user.click(await bell('Thông báo'));
    const within_ = within(await dialog());
    expect((await within_.findByRole('alert')).textContent).toBe(
      'Không tải được thông báo.',
    );

    server.listFails = false;
    await user.click(within_.getByRole('button', { name: 'Thử lại' }));

    expect(await list()).toBeTruthy();
  });

  it.each([false, true])(
    'counts and filters the unread rows of an opening (phone: %s)',
    async (phone) => {
      const { user } = open({ phone });
      await user.click(await bell('Thông báo, 1 chưa đọc'));
      await list();
      const shown = within(await dialog());
      const chip = (name: RegExp) => shown.getByRole('button', { name });
      const titles = async () =>
        within(await list())
          .getAllByRole('listitem')
          .map((row) => row.textContent!.slice(0, 6));
      expect(chip(/^Tất cả\s*2$/).getAttribute('aria-pressed')).toBe('true');

      await user.click(chip(/^Chưa đọc\s*1$/));
      expect(await titles()).toEqual(['Thẻ VI']);

      await user.click(chip(/^Tất cả\s*2$/));
      expect(await titles()).toEqual(['Thẻ VI', 'Lọ Thi']);
    },
  );

  it('tints a row by whether it was unread, and says the dialog line from 768px', async () => {
    const { user } = open();
    await user.click(await bell('Thông báo, 1 chưa đọc'));
    const rows = within(await list()).getAllByRole('listitem');
    const tile = (row: HTMLElement) =>
      row.querySelector('a > span')!.className.split(' ');

    expect(tile(rows[0]!)).toContain('bg-warning-soft');
    expect(tile(rows[1]!)).toContain('bg-surface-2');
    expect((await dialog()).textContent).toContain(
      'Cảnh báo ngân sách và nhắc hạn trả nợ',
    );
  });

  it('keeps the look of the dialog that it opened in on a narrow resize', async () => {
    vi.stubGlobal('innerWidth', 1024);
    const { user } = open();
    await user.click(await bell('Thông báo, 1 chưa đọc'));
    const rows = await list();
    const settings = () =>
      screen.getByRole('link', { name: /Cài đặt thông báo/ });

    act(() => {
      vi.stubGlobal('innerWidth', 390);
      window.dispatchEvent(new Event('resize'));
    });

    expect(settings().className.split(' ')).toContain('h-9.5');
    expect(settings().className.split(' ')).not.toContain('w-full');
    expect(rows.className.split(' ')).toContain('overflow-y-auto');
  });

  it.each([
    ['Lọ Thiết yếu đã dùng 90%', '/budget'],
    ['Thẻ VIB đến hạn 05/12', `/debts/${id(601)}`],
    ['Cài đặt thông báo', '/settings/notifications'],
  ])('follows "%s" to %s and closes', async (name, path) => {
    const { router, user } = open();
    await user.click(await bell('Thông báo, 1 chưa đọc'));
    await list();

    await user.click(
      within(await dialog()).getByRole('link', { name: new RegExp(name) }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the notification settings (AC-4)', () => {
  const path = '/settings/notifications';
  const toggle = (name: string) => screen.findByRole('switch', { name });
  const checked = (element: HTMLElement) =>
    element.getAttribute('aria-checked');

  it('shows the saved switches under a header of its own', async () => {
    open({ path });

    expect(checked(await toggle('Lọ dùng quá 85%: Email'))).toBe('true');
    expect(checked(await toggle('Nhắc hạn trả nợ: Email'))).toBe('false');
    expect(checked(await toggle('Nhắc hạn trả nợ: Trong ứng dụng'))).toBe(
      'true',
    );
    const main = within(screen.getByRole('main'));
    expect(
      main.getByRole('heading', { level: 1, name: 'Thông báo' }),
    ).toBeTruthy();
    // Search and the bell are the side's from 768px (ADR-084).
    expect(main.queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(main.queryByRole('button', { name: /^Thông báo/ })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Cài đặt' })).toBeNull();
    expect(screen.queryByText(/chưa được xác thực/)).toBeNull();
  });

  it('goes to "Cài đặt" on a phone when there is nothing to go back to', async () => {
    const { router, user } = open({ path, phone: true });

    await user.click(await screen.findByRole('button', { name: 'Quay lại' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings'),
    );
  });

  it('adds a transaction from its header below 1024px', async () => {
    vi.stubGlobal('innerWidth', 900);
    open({ path });
    await toggle('Lọ dùng quá 85%: Email');

    expect(
      within(screen.getByRole('main')).getByRole('button', {
        name: 'Thêm giao dịch',
      }),
    ).toBeTruthy();
  });

  it('keeps its header while the switches load', async () => {
    const { server } = open({ path, holdRead: true });
    await screen.findByRole('status', { name: 'Đang tải cài đặt thông báo' });
    const title = screen.getByRole('heading', { level: 1 });

    server.heldRead!(json({ settings: allOn }));
    await toggle('Lọ dùng quá 85%: Email');

    expect(title.isConnected).toBe(true);
  });

  it('sends a change at once, with both switches of its type', async () => {
    const { server, user } = open({ path, phone: true });
    await user.click(await toggle('Nhắc hạn trả nợ: Email'));

    await waitFor(async () =>
      expect(checked(await toggle('Nhắc hạn trả nợ: Email'))).toBe('true'),
    );
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        path: '/notification-settings/debt_due',
        body: { inApp: true, email: true },
      },
    ]);
  });

  it('puts a switch back when the save fails', async () => {
    const { user } = open({
      path,
      writeAnswer: () => json({ code: 'INTERNAL_ERROR', message: 'no' }, 500),
    });
    await user.click(await toggle('Lọ dùng quá 85%: Email'));

    expect(await screen.findByRole('button', { name: 'Đã hiểu' })).toBeTruthy();
    await waitFor(async () => {
      const email = (await toggle(
        'Lọ dùng quá 85%: Email',
      )) as HTMLButtonElement;
      expect([checked(email), email.disabled]).toEqual(['true', false]);
    });
  });

  it('locks the email switches of an unverified address, and writes nothing for it', async () => {
    session.emailVerified = false;
    const { server, user } = open({ path });

    expect(await screen.findByText(/chưa được xác thực/)).toBeTruthy();
    expect(
      screen.getByText(
        'FinTrack chưa gửi email được tới a@example.com. Xác thực để bật thông báo qua email.',
      ),
    ).toBeTruthy();
    for (const name of ['Lọ dùng quá 85%: Email', 'Nhắc hạn trả nợ: Email']) {
      const email = (await toggle(name)) as HTMLButtonElement;
      expect([checked(email), email.disabled]).toEqual(['false', true]);
    }
    expect(screen.getAllByText('Cần xác thực email')).toHaveLength(2);
    expect(server.writes).toEqual([]);

    // The in-app switch still saves, and sends the stored email choice as it is.
    await user.click(await toggle('Lọ dùng quá 85%: Trong ứng dụng'));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toEqual({ inApp: false, email: true });
  });

  it.each([
    [{ data: { status: true }, error: null }, 'Đã gửi lại email xác thực'],
    [
      { data: null, error: { status: 429 } },
      'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    ],
  ])('sends the verification mail again, and says %j', async (answer, told) => {
    session.emailVerified = false;
    resend.mockResolvedValue(answer);
    const { user } = open({ path });

    await user.click(
      await screen.findByRole('button', { name: 'Gửi lại email xác thực' }),
    );

    expect(await screen.findByText(told)).toBeTruthy();
    expect(resend).toHaveBeenCalledWith({
      email: 'a@example.com',
      callbackURL: `${window.location.origin}/verify-email`,
    });
  });

  it('offers no lock and no resend to a verified address', async () => {
    open({ path });

    const email = (await toggle('Lọ dùng quá 85%: Email')) as HTMLButtonElement;
    expect(email.disabled).toBe(false);
    expect(screen.queryByText('Cần xác thực email')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Gửi lại email xác thực' }),
    ).toBeNull();
  });

  it('reads the switches again on focus, before a change (R1-1)', async () => {
    const { server, user } = open({ path });
    expect(checked(await toggle('Lọ dùng quá 85%: Email'))).toBe('true');
    // Switched off on another device while this screen stays open.
    server.settings = [
      { type: 'jar_alert', inApp: true, email: false },
      allOn[1]!,
    ];
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(async () =>
      expect(checked(await toggle('Lọ dùng quá 85%: Email'))).toBe('false'),
    );

    await user.click(await toggle('Lọ dùng quá 85%: Trong ứng dụng'));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toEqual({ inApp: false, email: false });
    focusManager.setFocused(undefined);
  });

  it('keeps a saved switch when an older read ends after it (R2-1)', async () => {
    const { server, user } = open({ path });
    const email = await toggle('Lọ dùng quá 85%: Email');
    expect(checked(email)).toBe('true');

    // A read starts on focus, with the switches as they are now, and waits.
    server.holdRead = true;
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => expect(server.heldRead).not.toBeNull());
    const before = server.settings;

    await user.click(email);
    await waitFor(() => expect(server.writes).toHaveLength(1));
    await waitFor(async () =>
      expect(checked(await toggle('Lọ dùng quá 85%: Email'))).toBe('false'),
    );

    // The older read answers now, with what the switches were.
    server.heldRead!(json({ settings: before }));
    await vi.advanceTimersByTimeAsync(50);

    expect(checked(await toggle('Lọ dùng quá 85%: Email'))).toBe('false');
    focusManager.setFocused(undefined);
  });

  it('shows the switch as stored while a failed save is read again (R1-4)', async () => {
    const { server, user } = open({ path });
    const email = await toggle('Lọ dùng quá 85%: Email');
    server.writeAnswer = () => {
      server.settingsHang = true;
      return json({ code: 'INTERNAL_ERROR', message: 'no' }, 500);
    };
    await user.click(email);

    await screen.findByRole('button', { name: 'Đã hiểu' });
    expect(checked(email)).toBe('true');
    expect((email as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows a labelled skeleton while the switches load (R1-2)', async () => {
    const { server } = open({ path, settingsHang: true });

    expect(
      await screen.findByRole('status', {
        name: 'Đang tải cài đặt thông báo',
      }),
    ).toBeTruthy();
    expect(server.writes).toEqual([]);
  });

  it('hides the phone header and bottom bar', async () => {
    open({ path, phone: true });
    await toggle('Lọ dùng quá 85%: Email');

    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    expect(
      screen.queryByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeNull();
  });
});

describe('"Nhắc tôi" on S06 (AC-5)', () => {
  it('opens the notification settings', async () => {
    const { router, user } = open({ path: '/debts' });

    await user.click(await screen.findByRole('link', { name: 'Nhắc tôi' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings/notifications'),
    );
  });
});
