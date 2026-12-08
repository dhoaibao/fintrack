import { createMemoryHistory } from '@tanstack/react-router';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiServer, profile } from '../ai-providers/test-api.js';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { BellButton, type BellLook } from '../notifications/bell.js';
import { placeAfterSwitch } from './app-shell.js';
import { SIDEBAR_KEY } from './sidebar.js';

const signOutMock = vi.fn();
const session = vi.hoisted(() => ({ signedIn: true }));
const flags = vi.hoisted(() => ({
  themeChoice: false,
  walletManagement: false,
}));

vi.mock('../lib/features.js', () => ({ FEATURES: flags }));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: session.signedIn
        ? { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } }
        : null,
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: (...args: unknown[]) => signOutMock(...args),
    sendVerificationEmail: vi.fn(),
  },
}));

const GOAL = '/goals/abcdef00-0000-4000-8000-000000000901';
const DEBT = '/debts/abcdef00-0000-4000-8000-000000000601';
const SUB_PAGES = [
  '/settings',
  '/settings/',
  '/settings/ai-providers',
  '/settings/notifications',
  '/wallets',
  GOAL,
  `${GOAL}/`,
  DEBT,
];

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function renderAt(path: string, width = 1440) {
  setWidth(width);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  const view = render(<App router={router} />);
  return { router, view, user: userEvent.setup() };
}

const sideNav = () => screen.findByRole('navigation', { name: 'Điều hướng' });
const bottomNav = () =>
  screen.findByRole('navigation', { name: 'Điều hướng dưới' });
const noBottomNav = () =>
  screen.queryByRole('navigation', { name: 'Điều hướng dưới' });
const account = () => screen.findByRole('button', { name: 'Tài khoản' });
const current = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.getAttribute('aria-label') ?? link.textContent);
const names = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map((link) => link.getAttribute('aria-label') ?? link.textContent);

const PLAN = ['Ngân sách', 'Mục tiêu', 'Nợ'];
/** The entries of the side with the wallets' flag off, then on (ADR-084). */
const ENTRIES = ['Tổng quan', 'Giao dịch', ...PLAN, 'Cài đặt'];
const WITH_WALLETS = ['Tổng quan', 'Giao dịch', 'Ví', ...PLAN, 'Cài đặt'];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  flags.themeChoice = false;
  flags.walletManagement = false;
  session.signedIn = true;
  signOutMock.mockImplementation(async () => {
    session.signedIn = false;
    return { data: { success: true }, error: null };
  });
  vi.stubGlobal('fetch', vi.fn(createAiServer([profile(1)]).fetch));
});

afterEach(() => {
  setWidth(1024);
  vi.unstubAllGlobals();
});

describe('the sidebar from 1280px', () => {
  it('shows the logo, the workspace, the entries by task, and the user', async () => {
    renderAt('/debts');
    const nav = await sideNav();

    expect(names(nav)).toEqual(ENTRIES);
    expect(
      within(within(nav).getByRole('group', { name: 'Kế hoạch' }))
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(PLAN);
    expect(within(nav).queryByRole('group', { name: 'Tài chính' })).toBeNull();
    expect(within(nav).queryByRole('group', { name: 'Cài đặt' })).toBeNull();
    expect(current(nav)).toEqual(['Nợ']);

    const side = nav.closest('aside')!;
    expect(side.querySelector('img')!.getAttribute('src')).toBe('/favicon.svg');
    expect(
      within(side).getByRole('button', { name: 'Thu gọn thanh bên' }),
    ).toBeTruthy();
    expect(await within(side).findByText('Cá nhân')).toBeTruthy();
    expect(within(side).getByText('Không gian')).toBeTruthy();
    expect((await account()).textContent).toContain('Minh Anh');
    expect((await account()).textContent).toContain('anh@example.com');
    expect(noBottomNav()?.className.split(' ')).toContain('md:hidden');
  });

  it.each([1440, 1024])('marks no entry on /account at %ipx', async (width) => {
    renderAt('/account', width);

    expect(current(await sideNav())).toEqual([]);
  });

  it('lists Ví after Giao dịch while the wallets are open', async () => {
    flags.walletManagement = true;
    renderAt('/');

    expect(names(await sideNav())).toEqual(WITH_WALLETS);
  });

  const MARKS = [
    ['/', 'Tổng quan'],
    ['/transactions', 'Giao dịch'],
    ['/transactions/recurring', 'Giao dịch'],
    ['/transactions/recurring/', 'Giao dịch'],
    ['/wallets', 'Ví'],
    ['/budget', 'Ngân sách'],
    ['/goals', 'Mục tiêu'],
    [GOAL, 'Mục tiêu'],
    ['/debts', 'Nợ'],
    [DEBT, 'Nợ'],
    ['/settings', 'Cài đặt'],
    ['/settings/', 'Cài đặt'],
    ['/settings/ai-providers', 'Cài đặt'],
    ['/settings/notifications', 'Cài đặt'],
  ] as const;

  it.each(
    [1440, 1024].flatMap((width) =>
      MARKS.map(([path, label]) => [path, label, width] as const),
    ),
  )('marks %s as %s alone at %ipx', async (path, label, width) => {
    flags.walletManagement = true;
    renderAt(path, width);

    expect(current(await sideNav())).toEqual([label]);
  });

  it('goes where its links lead', async () => {
    const { router, user } = renderAt('/');

    await user.click(
      within(await sideNav()).getByRole('link', { name: 'Mục tiêu' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/goals'));
  });

  it('folds into the rail and stays so after a reload', async () => {
    const first = renderAt('/');
    await first.user.click(
      await screen.findByRole('button', { name: 'Thu gọn thanh bên' }),
    );

    const folded = await sideNav();
    expect(names(folded)).toEqual(ENTRIES);
    expect(within(folded).queryByRole('group')).toBeNull();
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe('collapsed');
    first.view.unmount();

    const second = renderAt('/');
    expect(names(await sideNav())).toEqual(ENTRIES);
    await second.user.click(
      screen.getByRole('button', { name: 'Mở rộng thanh bên' }),
    );
    expect(
      within(await sideNav()).getByRole('group', { name: 'Kế hoạch' }),
    ).toBeTruthy();
  });
});

describe('the rail from 768 to 1279px', () => {
  it.each([768, 1024, 1279])(
    'shows the seven entries by name and the avatar at %ipx',
    async (width) => {
      flags.walletManagement = true;
      renderAt('/debts', width);
      const nav = await sideNav();

      expect(names(nav)).toEqual(WITH_WALLETS);
      expect(current(nav)).toEqual(['Nợ']);
      for (const link of within(nav).getAllByRole('link')) {
        expect(link.textContent).toBe('');
        expect(link.getAttribute('title')).toBe(
          link.getAttribute('aria-label'),
        );
      }
      expect((await account()).textContent).toBe('MA');
      expect(screen.queryByText('Không gian')).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Mở rộng thanh bên' }),
      ).toBeNull();
    },
  );

  it('keeps an add button below 1024px on a screen with its own header', async () => {
    const { user } = renderAt('/debts', 900);
    await sideNav();
    const [inHeader] = screen.getAllByRole('button', {
      name: 'Thêm giao dịch',
    });
    expect(inHeader!.closest('header')).not.toBeNull();

    await user.click(inHeader!);

    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  const headerAdd = () =>
    screen
      .getAllByRole('button', { name: 'Thêm giao dịch' })
      .find((button) => button.closest('header'))!;

  it('opens quick add when the add of the transactions is held below 1024px', async () => {
    renderAt('/transactions', 900);
    await sideNav();

    fireEvent.pointerDown(headerAdd(), { button: 0 });

    expect(
      await screen.findByRole('dialog', { name: 'Nhập nhanh bằng AI' }),
    ).toBeTruthy();
  });

  it('keeps the plain add button of the transactions from 1024px', async () => {
    renderAt('/transactions', 1024);
    await sideNav();

    expect(headerAdd().getAttribute('title')).toBeNull();
  });

  it('has no add button of its own from 1024px', async () => {
    renderAt('/debts', 1024);
    await sideNav();

    const header = screen.getByRole('main').querySelector('header')!;
    expect(
      within(header).queryByRole('button', { name: 'Thêm giao dịch' }),
    ).toBeNull();
  });
});

/** Whether b comes after a in the page. */
const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const sideTools = async () => {
  const nav = await sideNav();
  const side = nav.closest('aside')!;
  return {
    nav,
    search: within(side).getByRole('button', { name: 'Tìm kiếm' }),
    bell: within(side).getByRole('button', { name: /^Thông báo/ }),
  };
};

describe('search and the bell of the side (ADR-084)', () => {
  it('stand in one row above the entries of the sidebar, outside them', async () => {
    renderAt('/budget');
    const { nav, search, bell } = await sideTools();

    expect(search.textContent).toContain('Tìm kiếm');
    expect(search.querySelector('kbd')).not.toBeNull();
    expect(search.querySelector('svg')!.getAttribute('class')).toContain(
      'size-4',
    );
    expect(bell.className.split(' ')).toEqual(
      expect.arrayContaining(['size-9', 'border', 'border-border']),
    );
    expect(search.parentElement).toBe(bell.parentElement);
    expect(follows(search, bell)).toBe(true);
    expect(follows(bell, nav)).toBe(true);
    expect(nav.contains(search) || nav.contains(bell)).toBe(false);
    expect(names(nav)).toEqual(ENTRIES);
  });

  it.each([768, 1024, 1279])(
    'are named icons above a line of the rail at %ipx',
    async (width) => {
      renderAt('/debts', width);
      const { nav, search, bell } = await sideTools();

      for (const button of [search, bell]) {
        expect(button.textContent).toBe('');
        expect(button.getAttribute('title')).toBe(
          button.getAttribute('aria-label'),
        );
        expect(button.className.split(' ')).toEqual(
          expect.arrayContaining(['h-10', 'w-11']),
        );
      }
      const line = bell.nextElementSibling!;
      expect(line.className.split(' ')).toEqual(
        expect.arrayContaining(['h-px', 'bg-border']),
      );
      expect(follows(search, bell)).toBe(true);
      expect(follows(line, nav)).toBe(true);
      expect(names(nav)).toEqual(ENTRIES);
    },
  );

  it('are icons of the rail once the sidebar is folded', async () => {
    const { user } = renderAt('/');
    await user.click(
      await screen.findByRole('button', { name: 'Thu gọn thanh bên' }),
    );

    const { search, bell } = await sideTools();

    expect(search.getAttribute('title')).toBe('Tìm kiếm');
    expect(bell.getAttribute('title')).toBe('Thông báo');
  });

  const PLACES = [
    '/',
    '/transactions',
    '/transactions/recurring',
    '/budget',
    GOAL,
    DEBT,
    '/settings',
    '/settings/ai-providers',
    '/settings/notifications',
  ];

  it.each([1440, 1024].flatMap((width) => PLACES.map((path) => [path, width])))(
    'open the palette and the notifications on %s at %ipx',
    async (path, width) => {
      const { user } = renderAt(path as string, width as number);

      await user.click((await sideTools()).search);
      expect(
        await screen.findByRole('dialog', { name: 'Tìm nhanh' }),
      ).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Tìm nhanh' })).toBeNull(),
      );

      await user.click((await sideTools()).bell);
      expect(
        await screen.findByRole('dialog', { name: 'Thông báo' }),
      ).toBeTruthy();
    },
  );

  it.each<BellLook>(['sidebar', 'rail'])(
    'gives the %s bell a dot and a count only while anything is unread',
    (look) => {
      const { rerender } = render(
        <BellButton look={look} unread={2} onClick={() => {}} />,
      );
      const bell = screen.getByRole('button');
      expect(bell.getAttribute('aria-label')).toBe('Thông báo, 2 chưa đọc');
      expect(bell.querySelector('.bg-warning')).not.toBeNull();

      rerender(<BellButton look={look} unread={0} onClick={() => {}} />);
      expect(bell.getAttribute('aria-label')).toBe('Thông báo');
      expect(bell.querySelector('.bg-warning')).toBeNull();
    },
  );
});

describe('the phone shell below 768px', () => {
  it('has four tabs around the add button, and no sidebar', async () => {
    const { router, user } = renderAt('/', 390);
    const bar = await bottomNav();

    expect(names(bar)).toEqual([
      'Tổng quan',
      'Giao dịch',
      'Kế hoạch',
      'Tài khoản',
    ]);
    expect(
      within(bar)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Thêm giao dịch']);
    expect(current(bar)).toEqual(['Tổng quan']);
    expect(screen.queryByRole('navigation', { name: 'Điều hướng' })).toBeNull();
    const header = (await account()).closest('header')!;
    expect(
      within(header).getByRole('button', { name: 'Tìm kiếm' }),
    ).toBeTruthy();
    expect(
      within(header).getByRole('button', { name: /^Thông báo/ }),
    ).toBeTruthy();

    // A new session has opened no plan screen: Kế hoạch is the budget.
    await user.click(within(bar).getByRole('link', { name: 'Kế hoạch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/budget'));
  });

  it.each([
    ['/', 'Tổng quan'],
    ['/transactions', 'Giao dịch'],
    ['/transactions/recurring', 'Giao dịch'],
    ['/transactions/recurring/', 'Giao dịch'],
    ['/budget', 'Kế hoạch'],
    ['/goals', 'Kế hoạch'],
    ['/debts', 'Kế hoạch'],
    ['/account', 'Tài khoản'],
  ])('marks %s as %s alone on the bar', async (path, label) => {
    renderAt(path, 390);

    expect(current(await bottomNav())).toEqual([label]);
  });

  it.each([
    ['/goals', '/goals'],
    [DEBT, '/debts'],
    ['/budget', '/budget'],
  ])('returns Kế hoạch to the plan screen of %s', async (opened, plan) => {
    const { router, user } = renderAt(opened, 390);
    await screen.findByRole('main');
    await act(() => router.navigate({ to: '/' }));
    const bar = await bottomNav();

    await user.click(within(bar).getByRole('link', { name: 'Kế hoạch' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(plan));
    expect(current(await bottomNav())).toEqual(['Kế hoạch']);
  });

  it('keeps the bar on the rule screen, with no back button', async () => {
    renderAt('/transactions/recurring', 390);

    expect(current(await bottomNav())).toEqual(['Giao dịch']);
    expect(screen.queryByRole('button', { name: /^Quay lại/ })).toBeNull();
  });

  it('opens the form on a tap of the add button', async () => {
    const { user } = renderAt('/', 390);

    await user.click(
      within(await bottomNav()).getByRole('button', { name: 'Thêm giao dịch' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  it('opens quick add when the add button is held', async () => {
    renderAt('/', 390);
    const add = within(await bottomNav()).getByRole('button', {
      name: 'Thêm giao dịch',
    });

    fireEvent.pointerDown(add, { button: 0 });

    expect(
      await screen.findByRole('dialog', { name: 'Nhập nhanh bằng AI' }),
    ).toBeTruthy();
  });

  it.each(SUB_PAGES)(
    'leaves %s to its own header, with no bar',
    async (path) => {
      renderAt(path, 390);
      await screen.findByRole('main');

      expect(noBottomNav()).toBeNull();
      expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    },
  );
});

describe('the account menu', () => {
  it.each([1440, 1024])(
    'shows the user, the settings, and the way out at %ipx',
    async (width) => {
      // The sidebar has Ví, so the menu leaves it out from 768px.
      flags.walletManagement = true;
      const { router, user } = renderAt('/debts', width);
      await user.click(await account());
      const menu = await screen.findByRole('menu', { name: 'Tài khoản' });

      expect(menu.textContent).toContain('Minh Anh');
      expect(menu.textContent).toContain('anh@example.com');
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual([
        'Cá nhân (đang dùng)',
        'Tạo không gian mới',
        'Cài đặt',
        'Đăng xuất',
      ]);
      expect(within(menu).queryByText('Giao diện')).toBeNull();

      await user.click(within(menu).getByRole('menuitem', { name: 'Cài đặt' }));
      await waitFor(() =>
        expect(router.state.location.pathname).toBe('/settings'),
      );
    },
  );

  it('is a bottom sheet on a phone', async () => {
    const { user } = renderAt('/', 390);
    await user.click(await account());
    const sheet = await screen.findByRole('dialog', { name: 'Tài khoản' });

    expect(sheet.textContent).toContain('anh@example.com');
    expect(within(sheet).getByRole('button', { name: 'Cài đặt' })).toBeTruthy();
    expect(within(sheet).queryByText('Quản lý ví')).toBeNull();
    expect(within(sheet).queryByText('Giao diện')).toBeNull();
  });

  it.each([
    [1440, 'menuitem', false],
    // With the theme row, the menu is a popover of buttons.
    [1440, 'button', true],
    [390, 'button', true],
  ])('signs out and goes to /sign-in at %ipx', async (width, role, themed) => {
    flags.themeChoice = themed;
    const { router, user } = renderAt('/', width);
    await user.click(await account());

    await user.click(await screen.findByRole(role, { name: 'Đăng xuất' }));

    await waitFor(() => expect(signOutMock).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sign-in'),
    );
  });
});

describe('the parts behind flags', () => {
  it('offers no theme and sets none while the flag is off', async () => {
    window.localStorage.setItem('fintrack.theme', 'dark');
    renderAt('/');
    await sideNav();

    expect(screen.queryByRole('radiogroup', { name: 'Giao diện' })).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('chooses the theme from the menu once open, and not from the sidebar', async () => {
    flags.themeChoice = true;
    const { user } = renderAt('/');
    const side = (await sideNav()).closest('aside')!;
    expect(
      within(side).queryByRole('radiogroup', { name: 'Giao diện' }),
    ).toBeNull();

    await user.click(await account());
    // A popover of buttons: a menu element may not hold the control.
    const menu = await screen.findByRole('dialog', { name: 'Tài khoản' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(within(menu).getByRole('button', { name: 'Cài đặt' })).toBeTruthy();
    expect(
      within(menu)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['Sáng', 'Tối', 'Hệ thống']);
    await user.click(within(menu).getByRole('radio', { name: 'Tối' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(within(menu).getByRole('radio', { name: 'Sáng' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('fintrack.theme')).toBe('light');
  });

  it.each([
    [null, 'Sáng', 'light'],
    ['dark', 'Tối', 'dark'],
  ])(
    'marks the theme chosen with %s kept on the device',
    async (kept, label, theme) => {
      flags.themeChoice = true;
      if (kept) window.localStorage.setItem('fintrack.theme', kept);
      const { user } = renderAt('/');
      await user.click(await account());
      const group = within(
        await screen.findByRole('dialog', { name: 'Tài khoản' }),
      ).getByRole('radiogroup', { name: 'Giao diện' });

      expect(
        within(group)
          .getByRole('radio', { name: label })
          .getAttribute('aria-checked'),
      ).toBe('true');
      expect(document.documentElement.dataset.theme).toBe(theme);
    },
  );

  it('leaves the wallets to "Tài khoản" on a phone', async () => {
    flags.walletManagement = true;
    const { user } = renderAt('/', 390);
    await user.click(await account());

    const sheet = await screen.findByRole('dialog', { name: 'Tài khoản' });
    expect(within(sheet).getByRole('button', { name: 'Cài đặt' })).toBeTruthy();
    expect(
      within(sheet).queryByRole('button', { name: 'Quản lý ví' }),
    ).toBeNull();
  });
});

describe('search', () => {
  it.each([
    ['MacIntel', '⌘K'],
    ['Linux x86_64', 'Ctrl K'],
  ])('shows the keys of the palette on %s as %s', async (platform, keys) => {
    const spy = vi
      .spyOn(navigator, 'platform', 'get')
      .mockReturnValue(platform);
    renderAt('/');

    const search = await screen.findByRole('button', { name: 'Tìm kiếm' });

    expect(search.querySelector('kbd')!.textContent).toBe(keys);
    spy.mockRestore();
  });

  it.each([1440, 800, 390])(
    'opens the palette in the new look from the button at %ipx',
    async (width) => {
      const { user } = renderAt('/', width);

      await user.click(await screen.findByRole('button', { name: 'Tìm kiếm' }));

      const palette = await screen.findByRole('dialog', { name: 'Tìm nhanh' });
      expect(palette.className.split(' ')).toEqual(
        expect.arrayContaining(['rounded-card', 'bg-surface', 'p-0']),
      );
      expect(
        within(palette)
          .getAllByRole('group')
          .map((group) => group.getAttribute('aria-label')),
      ).toEqual(['Màn hình', 'Thao tác']);
      // A phone has no Esc key, so it gets a button.
      expect(
        within(palette).queryByRole('button', { name: 'Đóng' }) !== null,
      ).toBe(width < 768);
    },
  );

  const SCREENS = [
    'Tổng quan',
    'Giao dịch',
    'Định kỳ',
    'Ví',
    'Ngân sách',
    'Mục tiêu',
    'Nợ',
    'Cài đặt',
    'Nhà cung cấp AI',
    'Cài đặt thông báo',
  ];
  const openPalette = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Tìm kiếm' }));
    return screen.findByRole('dialog', { name: 'Tìm nhanh' });
  };
  const screenNames = (palette: HTMLElement) =>
    within(within(palette).getByRole('group', { name: 'Màn hình' }))
      .getAllByRole('option')
      .map((option) => option.textContent ?? '');

  it('lists every screen of the navigation, in its order', async () => {
    flags.walletManagement = true;
    const { user } = renderAt('/');

    const shown = screenNames(await openPalette(user));

    expect(shown).toHaveLength(SCREENS.length);
    shown.forEach((name, index) => expect(name).toMatch(SCREENS[index]!));
  });

  it('leaves Ví out while the wallets are closed', async () => {
    const { user } = renderAt('/');

    const shown = screenNames(await openPalette(user));

    expect(shown).toHaveLength(SCREENS.length - 1);
    expect(shown.some((name) => name.startsWith('Ví'))).toBe(false);
  });

  it.each([
    ['dinh ky', 'Định kỳ', '/transactions/recurring'],
    ['vi', 'Ví', '/wallets'],
  ])('finds %s and opens %s', async (typed, label, path) => {
    flags.walletManagement = true;
    const { router, user } = renderAt('/');
    const palette = await openPalette(user);

    await user.type(
      within(palette).getByRole('combobox', {
        name: 'Tìm màn hình hoặc gõ khoản chi',
      }),
      typed,
    );
    expect(screenNames(palette)).toEqual([label]);
    await user.click(within(palette).getByRole('option', { name: label }));

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
  });

  it.each([
    [768, true],
    [767, false],
  ])('answers Ctrl+K at %ipx: %s', async (width, opens) => {
    renderAt('/', width);
    await screen.findByRole('button', { name: 'Tìm kiếm' });

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(screen.queryByRole('dialog', { name: 'Tìm nhanh' }) !== null).toBe(
      opens,
    );
  });
});

describe('the page beside the shell', () => {
  it.each([
    ['/', true],
    ['/transactions', true],
    ['/transactions/recurring', true],
    ['/budget', true],
    ['/goals', true],
    ['/goals/', true],
    [GOAL, true],
    ['/debts', true],
    ['/debts/', true],
    [DEBT, true],
    ['/settings', true],
    ['/settings/ai-providers', true],
    ['/settings/ai-providers/', true],
    ['/settings/notifications', true],
    ['/settings/notifications/', true],
  ])(
    'keeps search and the bell out of the header on %s: %s',
    async (path, side) => {
      renderAt(path);
      const tools = await sideTools();

      expect(screen.getByRole('main').contains(tools.search)).toBe(!side);
      const header = screen.getByRole('main').querySelector('header');
      if (header) {
        expect(
          within(header).queryByRole('button', { name: /^Tìm kiếm/ }),
        ).toBeNull();
        expect(
          within(header).queryByRole('button', { name: /^Thông báo/ }),
        ).toBeNull();
      }
    },
  );

  it('keeps 32px beside the sidebar, and leaves a phone to the screen', async () => {
    renderAt('/settings/notifications');
    const main = await screen.findByRole('main');
    const classes = main.className.split(' ');

    expect(classes).toEqual(
      expect.arrayContaining(['md:px-8', 'md:pt-7', 'max-w-[1200px]']),
    );
    expect(classes).not.toContain('px-4');
  });
});

describe('a switch of workspace', () => {
  it.each([
    '/settings',
    '/settings/ai-providers',
    '/transactions/recurring',
    '/account',
  ])('keeps the place on %s', (path) => {
    expect(placeAfterSwitch(path, {})).toBeNull();
  });
});
