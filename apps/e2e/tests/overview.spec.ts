import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const DAY = 86_400_000;

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

/** `YYYY-MM-DD` on the workspace's clock. */
function localDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(at);
}

async function read<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(path);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

async function create(page: Page, path: string, data: object) {
  const response = await page.request.post(path, { data });
  expect(response.status(), await response.text()).toBe(201);
}

/** A plan, rows of today and before, a goal, and a debt due in two days. */
async function seed(page: Page) {
  const { workspaces } = await read<{ workspaces: { id: string }[] }>(
    page,
    '/api/workspaces',
  );
  const base = `/api/workspaces/${workspaces[0]!.id}`;
  const { wallets } = await read<{ wallets: { id: string }[] }>(
    page,
    `${base}/wallets`,
  );
  const walletId = wallets[0]!.id;
  const { categories } = await read<{
    categories: { id: string; name: string }[];
  }>(page, `${base}/categories`);
  const categoryId = (name: string) =>
    categories.find((each) => each.name === name)!.id;

  await create(page, `${base}/budget`, {
    method: 'jars',
    income: '20000000',
    startDay: 1,
  });

  const now = new Date();
  const entry = (
    kind: 'income' | 'expense',
    amount: string,
    category: string,
    title: string,
    at = now,
  ) =>
    create(page, `${base}/transactions`, {
      kind,
      amount,
      walletId,
      categoryId: categoryId(category),
      occurredAt: at.toISOString(),
      title,
    });
  await entry('income', '20000000', 'Lương', 'Lương e2e');
  await entry('expense', '85000', 'Ăn uống', 'Cơm trưa');
  await entry('expense', '1250000', 'Hóa đơn', 'Tiền điện');
  await entry('expense', '640000', 'Di chuyển', 'Đổ xăng');
  const yesterday = new Date(now.getTime() - DAY);
  // On the 1st, yesterday is another month, which the card does not list.
  const hasEarlier =
    localDay(yesterday).slice(0, 7) === localDay(now).slice(0, 7);
  await entry('expense', '52000', 'Mua sắm', 'Bách hóa hôm qua', yesterday);
  // Day 1 of last month is within its same days, whatever today is.
  const [year, month] = localDay(now).split('-').map(Number);
  const lastMonth = new Date(Date.UTC(year!, month! - 2, 1))
    .toISOString()
    .slice(0, 7);
  await entry(
    'expense',
    '1000000',
    'Hóa đơn',
    'Tiền điện tháng trước',
    new Date(`${lastMonth}-01T12:00:00+07:00`),
  );

  const later = new Date(now.getTime() + 70 * DAY);
  await create(page, `${base}/goals`, {
    kind: 'sinking',
    name: 'Tết e2e',
    icon: 'gift',
    target: '15000000',
    deadline: localDay(later).slice(0, 7),
    newWallet: { name: 'Để dành', type: 'bank', openingBalance: '8500000' },
  });

  const dueOn = localDay(new Date(now.getTime() + 2 * DAY));
  await create(page, `${base}/debts`, {
    kind: 'installment',
    name: 'Vay xe e2e',
    icon: 'vehicle',
    aprBps: 1200,
    owed: '17800000',
    principal: '30000000',
    lender: 'FE',
    minPayment: '1650000',
    dueDay: Number(dueOn.slice(8)),
  });

  const spentThisMonth = hasEarlier ? '2.027.000' : '1.975.000';
  const remark = `Hóa đơn tăng 25% so với cùng kỳ T${Number(lastMonth.slice(5))}`;
  return { dueOn, hasEarlier, spentThisMonth, remark };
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

/** The budget card, named by its period. */
const BUDGET = /^Ngân sách (tháng|\d)/;

/** Search, the bell, quick add, and add, from the header or the band. */
async function useHeader(page: Page) {
  const phone = page.viewportSize()!.width < 768;
  const opens = async (button: string | RegExp, dialog: string) => {
    await page.getByRole('button', { name: button }).first().click();
    const shown = page.getByRole('dialog', { name: dialog });
    await expect(shown).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(shown).toBeHidden();
  };
  await opens('Tìm kiếm', 'Tìm nhanh');
  await opens(/^Thông báo/, 'Thông báo');
  await opens('Nhập AI', 'Nhập nhanh bằng AI');
  if (phone) {
    await page
      .getByRole('navigation', { name: 'Điều hướng dưới' })
      .getByRole('button', { name: 'Thêm giao dịch' })
      .click();
    const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
    await expect(form).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
  } else {
    await opens('Thêm giao dịch', 'Thêm giao dịch');
  }
}

const shot = (path: string) => ({
  path,
  animations: 'disabled' as const,
  fullPage: true,
});

test('the overview shows the seeded figures on a desktop', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.151' });
  await signUp(page, request);
  await page.setViewportSize(DESKTOP);
  const { dueOn, hasEarlier, spentThisMonth, remark } = await seed(page);
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: /^Chào buổi (sáng|chiều|tối), / }),
  ).toBeVisible();
  await expect(page.getByText(/^Tổng tài sản · \d+ ví$/)).toBeVisible();
  const flow = page.getByRole('region', { name: 'Dòng tiền' });
  await expect(flow.getByRole('radio', { name: '6T' })).toBeChecked();
  await expect(page.getByRole('img', { name: /^Tổng tài sản/ })).toHaveCount(0);
  await expect(
    page.getByRole('list', { name: 'Ví' }).getByRole('listitem').first(),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Nợ còn lại' })).toContainText(
    '₫',
  );

  const jars = page.getByRole('region', { name: BUDGET });
  await expect(jars.getByRole('listitem')).toHaveCount(6);

  const recent = page.getByRole('region', { name: 'Giao dịch gần đây' });
  await expect(recent.getByText('Cơm trưa')).toBeVisible();
  if (hasEarlier) {
    await expect(recent.getByText('Bách hóa hôm qua')).toBeVisible();
  }

  const categories = page.getByRole('region', { name: 'Chi theo danh mục' });
  await expect(
    categories.getByRole('img', { name: /Hóa đơn \d+%/ }),
  ).toBeVisible();
  await expect(categories).toContainText(remark);

  const [, month, day] = dueOn.split('-');
  await expect(
    page
      .getByRole('region', { name: 'Gợi ý' })
      .getByText(`Vay xe e2e đến hạn ${day}/${month}`),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Mục tiêu & quỹ' }).getByText('Tết e2e'),
  ).toBeVisible();
  const upcoming = page.getByRole('region', { name: 'Sắp đến hạn' });
  await expect(upcoming.getByText('Tổng 1 khoản sắp tới')).toBeVisible();

  // From 1280px the side column stands beside the main one.
  const columns = async () => ({
    main: (await page.locator('[data-block="main"]').boundingBox())!,
    side: (await page.locator('[data-block="side"]').boundingBox())!,
  });
  const wide = await columns();
  expect(wide.side.x).toBeGreaterThan(wide.main.x + wide.main.width);
  expect(Math.round(wide.side.width)).toBe(352);
  await expectNoSidewaysScroll(page);
  await useHeader(page);
  await page.screenshot(shot(testInfo.outputPath('desktop.png')));

  await flow
    .getByRole('button', { name: /^Tháng \d+\/\d{4}:/ })
    .last()
    .hover();
  await expect(page.getByTestId('chart-tooltip')).toContainText(
    /Thu 20\.000\.000\s₫/,
  );
  await expect(page.getByTestId('chart-tooltip')).toContainText(
    new RegExp(`Chi ${spentThisMonth.replaceAll('.', '\\.')}\\s₫`),
  );
  await page.screenshot(shot(testInfo.outputPath('desktop-tooltip.png')));

  // Every legend row keeps room for its name.
  const names = categories.getByRole('listitem').locator('span:nth-child(2)');
  const expectWholeNames = async () => {
    for (const name of await names.all()) {
      expect(
        await name.evaluate((node: unknown) => {
          const box = node as { scrollWidth: number; clientWidth: number };
          return box.scrollWidth - box.clientWidth;
        }),
        await name.innerText(),
      ).toBeLessThanOrEqual(0);
    }
  };
  await expectWholeNames();

  // A year of history, which a new workspace cannot have: the answer of the API
  // with the months of the artboard put in.
  await page.route('**/overview/insights', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { month: string };
    const [year, month] = body.month.split('-').map(Number);
    const totals = [
      142_000, 148_300, 145_900, 151_200, 155_800, 158_100, 163_400, 166_000,
      171_500, 175_200, 178_900, 186_400,
    ];
    await route.fulfill({
      response,
      json: {
        ...body,
        cashFlow: totals.map((total, index) => ({
          month: new Date(Date.UTC(year!, month! - 12 + index, 1))
            .toISOString()
            .slice(0, 7),
          income: `${total}000`,
          expense: `${total / 2}000`,
        })),
      },
    });
  });
  await page.reload();
  const months = page.getByRole('button', { name: /^Tháng \d+\/\d{4}:/ });
  await expect(months).toHaveCount(6);
  await flow.getByRole('radio', { name: '1N' }).click();
  await expect(months).toHaveCount(12);
  await months.nth(8).hover();
  await expect(page.getByTestId('chart-tooltip')).toContainText(
    '171.500.000 ₫',
  );
  await expectNoSidewaysScroll(page);
  await page.screenshot(shot(testInfo.outputPath('desktop-year.png')));

  // The narrowest wide screen keeps every block inside the page.
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(jars).toBeVisible();
  await expectNoSidewaysScroll(page);
  const narrow = await columns();
  expect(narrow.side.y).toBeGreaterThan(narrow.main.y + narrow.main.height - 1);
  await useHeader(page);
  await expect(months).toHaveCount(12);
  await expectWholeNames();
  await page.screenshot(shot(testInfo.outputPath('desktop-1024.png')));
});

test('the overview fits a phone and opens its rows', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.152' });
  await signUp(page, request);
  await page.setViewportSize(MOBILE);
  const { remark } = await seed(page);
  await page.goto('/');

  await expect(page.getByText(/^Tổng tài sản · \d+ ví$/)).toBeVisible();
  const jars = page.getByRole('region', { name: BUDGET });
  await expect(jars.getByRole('link', { name: 'Cả 6 lọ' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dòng tiền' })).toHaveCount(0);
  await expect(
    page.getByRole('list', { name: 'Ví' }).getByRole('listitem').first(),
  ).toBeVisible();
  await useHeader(page);
  const todays = page.getByRole('region', { name: 'Giao dịch hôm nay' });
  await expect(todays.getByText('Cơm trưa')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Gợi ý' })).toBeVisible();

  const more = page.getByRole('region', { name: 'Xem thêm' });
  await expect(more.getByText('1 mục tiêu')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.screenshot(shot(testInfo.outputPath('mobile.png')));

  for (const name of [/Chi theo danh mục/, /Mục tiêu & quỹ/, /Sắp đến hạn/]) {
    await more.getByRole('button', { name }).first().tap();
  }
  await expect(
    more.getByRole('img', { name: /^Chi theo danh mục:/ }),
  ).toBeVisible();
  await expect(more).toContainText(remark);
  await expect(more.getByText('Tết e2e')).toBeVisible();
  await expect(more.getByText('Vay xe e2e', { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.screenshot(shot(testInfo.outputPath('mobile-open.png')));

  await page
    .getByRole('button', { name: 'Chọn mục hiện trên Tổng quan' })
    .tap();
  const sheet = page.getByRole('dialog', { name: 'Tùy chỉnh Tổng quan' });
  await expect(sheet.getByRole('switch')).toHaveCount(6);
  await page.screenshot({
    path: testInfo.outputPath('mobile-customize.png'),
    animations: 'disabled',
  });
});

/**
 * The seed, with an income on day 1 of last month, and a total change put into
 * the insights: a workspace that began today has no earlier total (ADR-069).
 */
async function seedChanges(page: Page) {
  const seeded = await seed(page);
  const { workspaces } = await read<{ workspaces: { id: string }[] }>(
    page,
    '/api/workspaces',
  );
  const base = `/api/workspaces/${workspaces[0]!.id}`;
  const { wallets } = await read<{ wallets: { id: string; name: string }[] }>(
    page,
    `${base}/wallets`,
  );
  const { categories } = await read<{
    categories: { id: string; name: string }[];
  }>(page, `${base}/categories`);
  const [year, month] = localDay(new Date()).split('-').map(Number);
  const lastMonth = new Date(Date.UTC(year!, month! - 2, 1))
    .toISOString()
    .slice(0, 7);
  await create(page, `${base}/transactions`, {
    kind: 'income',
    amount: '16000000',
    walletId: wallets.find((each) => each.name === 'Tiền mặt')!.id,
    categoryId: categories.find((each) => each.name === 'Lương')!.id,
    occurredAt: new Date(`${lastMonth}-01T12:00:00+07:00`).toISOString(),
    title: 'Lương tháng trước',
  });
  await page.route('**/overview/insights', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { changes: object };
    await route.fulfill({
      response,
      json: {
        ...body,
        changes: {
          ...body.changes,
          total: {
            day: `${lastMonth}-05`,
            previous: '10000000',
            amount: '250000',
          },
        },
      },
    });
  });
  return {
    since: new RegExp(`so với 05/${lastMonth.slice(5)}`),
    before: `so với T${Number(lastMonth.slice(5))}`,
    // 20.000.000 in, less what was spent this month.
    moved: seeded.hasEarlier ? '+17,97 tr tháng này' : '+18,03 tr tháng này',
  };
}

test('the changes and comparisons of the overview and the wallets', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.217' });
  await signUp(page, request);
  await page.setViewportSize(DESKTOP);
  const { since, before, moved } = await seedChanges(page);
  await page.goto('/');

  const total = page.getByTestId('total-change');
  await expect(total).toContainText('2,5%');
  await expect(total).toContainText(/\+250\.000\s₫/);
  await expect(total).toContainText(since);
  const cash = page
    .getByRole('list', { name: 'Ví' })
    .getByRole('listitem')
    .filter({ hasText: 'Tiền mặt' });
  await expect(cash).toContainText(moved);
  const income = page.getByRole('region', { name: /^Thu tháng/ });
  await expect(income).toContainText('25%');
  await expect(income).toContainText(before);
  await expect(page.getByRole('region', { name: /^Chi tháng/ })).toContainText(
    before,
  );
  await expectNoSidewaysScroll(page);
  await page.screenshot(shot(testInfo.outputPath('changes.png')));

  await page.goto('/wallets');
  await expect(page.getByTestId('total-change')).toContainText(since);
  const row = page
    .getByRole('list', { name: 'Đang dùng' })
    .getByRole('listitem')
    .filter({ hasText: 'Tiền mặt' });
  await expect(row.getByText(moved).filter({ visible: true })).toHaveCount(1);
  await expectNoSidewaysScroll(page);
});

test('the changes and comparisons on a phone, with no line', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.218' });
  await signUp(page, request);
  await page.setViewportSize(MOBILE);
  const { since, before, moved } = await seedChanges(page);
  await page.goto('/');

  await expect(page.getByTestId('total-change')).toContainText(since);
  await expect(page.getByText(moved)).toBeVisible();
  for (const name of [/^Thu tháng/, /^Chi tháng/]) {
    await expect(page.getByRole('region', { name })).toContainText(before);
  }
  await expect(page.getByTestId('trend-line')).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test('a new workspace keeps its layout after a reload', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.153' });
  await signUp(page, request);
  await page.setViewportSize(DESKTOP);
  await page.goto('/');

  await expect(page.getByText('Chưa có kế hoạch ngân sách')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Chưa có giao dịch nào' }),
  ).toBeVisible();
  await expect(page.getByText('Chưa có mục tiêu nào.')).toBeVisible();
  await page.screenshot(shot(testInfo.outputPath('desktop-empty.png')));

  await page.getByRole('button', { name: 'Tùy chỉnh' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tùy chỉnh Tổng quan' });
  await dialog.getByRole('switch', { name: 'Sắp đến hạn' }).click();
  await page.screenshot({
    path: testInfo.outputPath('desktop-customize.png'),
    animations: 'disabled',
  });
  await dialog.getByRole('button', { name: 'Xong' }).click();

  await page.reload();
  await expect(page.getByText('Chưa có mục tiêu nào.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Sắp đến hạn' })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Tùy chỉnh' }).click();
  await dialog.getByRole('button', { name: 'Khôi phục mặc định' }).click();
  await dialog.getByRole('button', { name: 'Xong' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Sắp đến hạn' })).toBeVisible();
});
