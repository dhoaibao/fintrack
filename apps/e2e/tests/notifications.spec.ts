import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
// Served only by the test API process, which the web proxy does not forward.
const API = 'http://127.0.0.1:3100/__e2e';

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

/** How a device at this width activates a control: a tap, or a click. */
async function activate(locator: Locator, viewport: { width: number }) {
  if (viewport.width < 600) await locator.tap();
  else await locator.click();
}

async function expectNoSidewaysScroll(page: Page) {
  expect(
    // As text: these tests are typed without the DOM library.
    await page.evaluate(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    ),
    'horizontal overflow',
  ).toBe(0);
}

/** `days` after today on the workspace's clock, as `YYYY-MM-DD`. */
function dayAhead(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

async function workspaceOf(page: Page) {
  const get = async <T>(path: string) => {
    const response = await page.request.get(path);
    expect(response.ok(), path).toBe(true);
    return (await response.json()) as T;
  };
  const { workspaces } = await get<{ workspaces: { id: string }[] }>(
    '/api/workspaces',
  );
  const id = workspaces[0]!.id;
  const base = `/api/workspaces/${id}`;
  const { wallets } = await get<{ wallets: { id: string }[] }>(
    `${base}/wallets`,
  );
  const { categories } = await get<{
    categories: { id: string; name: string }[];
  }>(`${base}/categories`);
  const { user } = await get<{ user: { email: string } }>(
    '/api/auth/get-session',
  );
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`${base}${path}`, { data });
    expect(response.status(), await response.text()).toBe(201);
  };
  const debt = (name: string, days: number) =>
    post('/debts', {
      kind: 'installment',
      name,
      icon: 'vehicle',
      aprBps: 1200,
      owed: '17800000',
      principal: '30000000',
      lender: 'FE Credit',
      minPayment: '1650000',
      dueDay: Number(dayAhead(days).slice(8)),
    });
  return {
    id,
    email: user.email,
    walletId: wallets[0]!.id,
    foodId: categories.find((each) => each.name === 'Ăn uống')!.id,
    salaryId: categories.find((each) => each.name === 'Lương')!.id,
    post,
    debt,
  };
}

/** Notifications against the real API at both widths, the email captured. */
test('a member is told, reads it, and switches a type off', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, ip: '198.51.100.141' },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.142' },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const workspace = await workspaceOf(page);
    const run = async () => {
      const response = await request.get(`${API}/notifications-run`, {
        params: { workspaceId: workspace.id },
      });
      expect(response.status()).toBe(200);
      return (await response.json()) as { made: number; sent: number };
    };
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-${what}.png`),
        animations: 'disabled',
        fullPage: true,
      });

    await workspace.post('/budget', { method: 'jars' });
    await workspace.post('/transactions', {
      kind: 'income',
      amount: '32000000',
      walletId: workspace.walletId,
      categoryId: workspace.salaryId,
      occurredAt: new Date().toISOString(),
    });
    await workspace.post('/transactions', {
      kind: 'expense',
      amount: '15840000',
      walletId: workspace.walletId,
      categoryId: workspace.foodId,
      occurredAt: new Date().toISOString(),
    });
    await workspace.debt('Vay mua xe máy', 2);
    expect(await run()).toMatchObject({ made: 2, sent: 2 });
    const captured = (await (
      await request.get(`${API}/emails`, { params: { to: workspace.email } })
    ).json()) as { subject: string }[];
    expect(captured.map((email) => email.subject)).toContainEqual(
      expect.stringContaining('Vay mua xe máy đến hạn'),
    );

    await page.goto('/');
    const bell = page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' });
    await expect(bell).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot('bell');

    await activate(bell, viewport);
    const dialog = page.getByRole('dialog', { name: 'Thông báo' });
    await expect(
      dialog.getByRole('list', { name: 'Thông báo' }).getByRole('listitem'),
    ).toHaveCount(2);
    await expect(dialog).toContainText('Lọ Thiết yếu đã dùng 90%');
    // Both rows are new to this opening, and the chip keeps them.
    await activate(
      dialog.getByRole('button', { name: /^Chưa đọc\s*2$/ }),
      viewport,
    );
    await expect(
      dialog.getByRole('list', { name: 'Thông báo' }).getByRole('listitem'),
    ).toHaveCount(2);
    await expect(
      dialog.getByRole('link', { name: 'Cài đặt thông báo' }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot('list');
    // Opening it marked all read.
    await expect(
      page.getByRole('button', {
        name: 'Thông báo, 2 chưa đọc',
        includeHidden: true,
      }),
    ).toHaveCount(0);

    await activate(
      dialog.getByRole('link', { name: /Vay mua xe máy đến hạn/ }),
      viewport,
    );
    await expect(page).toHaveURL(/\/debts\/[0-9a-f-]{36}$/);
    await expect(dialog).toHaveCount(0);

    await page.goto('/settings/notifications');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Thông báo' }),
    ).toBeVisible();
    for (const channel of ['Trong ứng dụng', 'Email']) {
      const toggle = page.getByRole('switch', {
        name: `Nhắc hạn trả nợ: ${channel}`,
      });
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
      await activate(toggle, viewport);
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await expect(toggle).toBeEnabled();
    }
    await page.reload();
    await expect(
      page.getByRole('switch', { name: 'Nhắc hạn trả nợ: Email' }),
    ).toHaveAttribute('aria-checked', 'false');
    await expectNoSidewaysScroll(page);
    await shot('settings');

    // A new subject of the type that is off makes nothing.
    await workspace.debt('Trả góp laptop', 1);
    expect(await run()).toMatchObject({ made: 0, sent: 0 });
  }
});
