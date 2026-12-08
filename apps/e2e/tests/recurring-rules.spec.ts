import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const TABLET = { width: 1024, height: 800 };
const MOBILE = { width: 390, height: 844 };

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

interface Rule {
  amount: string;
  rrule: string;
  startsOn: string;
  status: string;
  title: string | null;
}

async function workspaceOf(page: Page) {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { workspaces: { id: string }[] };
  return body.workspaces[0]!.id;
}

async function rulesOf(page: Page, workspaceId: string): Promise<Rule[]> {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/recurring-rules`,
  );
  expect(response.ok(), await response.text()).toBe(true);
  return ((await response.json()) as { rules: Rule[] }).rules;
}

/** How a device at this width activates a control: a tap, or a click. */
async function activate(locator: Locator, viewport: { width: number }) {
  if (viewport.width < 600) await locator.tap();
  else await locator.click();
}

/**
 * The states that the API cannot be made to give here: only the worker pauses a
 * rule for its wallet or category, and no one can add a member yet. The rules
 * and the role are answered by the test; everything else is the real API.
 */
test('the rule screen holds every state at three widths', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.93' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const categoriesResponse = await page.request.get(
    `/api/workspaces/${workspaceId}/categories`,
  );
  const { categories } = (await categoriesResponse.json()) as {
    categories: { id: string; kind: string; name: string }[];
  };
  const walletsResponse = await page.request.get(
    `/api/workspaces/${workspaceId}/wallets`,
  );
  const { wallets } = (await walletsResponse.json()) as {
    wallets: { id: string }[];
  };
  const category = categories.find((each) => each.kind === 'expense')!;

  const rule = (n: number, changes: Record<string, unknown>) => ({
    id: `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`,
    kind: 'expense',
    amount: '999999999999',
    walletId: wallets[0]!.id,
    categoryId: category.id,
    title: 'Tiền thuê nhà và phí quản lý chung cư hằng tháng',
    note: null,
    rrule: 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=-1;UNTIL=20311231',
    startsOn: '2026-01-31',
    nextRunOn: '2027-01-31',
    status: 'active',
    pausedAt: null,
    pauseReason: null,
    ...changes,
  });
  const paused = (n: number, pauseReason: string) =>
    rule(n, {
      status: 'paused',
      pauseReason,
      pausedAt: '2026-11-01T00:00:00.000Z',
    });
  await page.route('**/api/workspaces/*/recurring-rules', (route) =>
    route.fulfill({
      json: {
        rules: [
          rule(1, {}),
          paused(2, 'owner'),
          paused(3, 'wallet_invalid'),
          paused(4, 'category_invalid'),
          rule(5, { status: 'ended', nextRunOn: null }),
        ],
      },
    }),
  );

  for (const role of ['owner', 'member']) {
    await page.route('**/api/workspaces', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        workspaces: { role: string }[];
      };
      await route.fulfill({
        response,
        json: {
          workspaces: body.workspaces.map((each) => ({ ...each, role })),
        },
      });
    });
    for (const [name, viewport] of [
      ['desktop', DESKTOP],
      ['tablet', TABLET],
      ['mobile', MOBILE],
    ] as const) {
      await page.setViewportSize(viewport);
      await page.goto('/transactions/recurring');
      const list = page.getByRole('list', { name: 'Lịch định kỳ' });
      await expect(list.getByRole('listitem')).toHaveCount(5);
      await expect(
        list.getByText('Ví không còn dùng được. Đổi ví rồi tiếp tục.'),
      ).toBeVisible();
      await expect(list.getByText('Đã kết thúc')).toBeVisible();
      // Long names and amounts must not push the page sideways.
      expect(
        // As text: these tests are typed without the DOM library.
        await page.evaluate(
          'document.documentElement.scrollWidth - document.documentElement.clientWidth',
        ),
        'horizontal overflow',
      ).toBe(0);
      await expect(list.getByRole('button')).toHaveCount(
        role === 'owner' ? 5 : 0,
      );
      await expect(
        page.getByRole('button', { name: 'Thêm lịch định kỳ' }),
      ).toHaveCount(role === 'owner' ? 1 : 0);
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${role}-states.png`),
        animations: 'disabled',
        fullPage: true,
      });
    }
    await page.unroute('**/api/workspaces');
  }
});

/**
 * The rule screen at three widths, against the real API: from the transactions
 * header to an empty list again. No worker runs here, so no transaction is
 * created.
 */
test('the owner manages a recurring rule at three widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, entry: 'Định kỳ', ip: '91' },
    { name: 'tablet', viewport: TABLET, entry: 'Định kỳ', ip: '95' },
    // The tab of every width (ADR-084).
    { name: 'mobile', viewport: MOBILE, entry: 'Định kỳ', ip: '92' },
  ];

  for (const [index, { name, viewport, entry, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({
      'x-forwarded-for': `198.51.100.${ip}`,
    });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-${what}.png`),
        animations: 'disabled',
      });

    await page.goto('/transactions');
    await expect(
      page.getByRole('main').getByRole('link', { name: entry, exact: true }),
    ).toBeInViewport({ ratio: 1 });
    // The entry must not push the title onto a second line.
    const heading = page.getByRole('heading', { name: 'Giao dịch', level: 1 });
    const height = (await heading.boundingBox())!.height;
    expect(height, 'title height').toBeLessThan(50);
    // A new workspace has no transaction, so this is the loaded page.
    await expect(page.getByText('Chưa có giao dịch nào')).toBeVisible();
    await shot('entry');
    await activate(
      page.getByRole('main').getByRole('link', { name: entry, exact: true }),
      viewport,
    );
    await expect(page).toHaveURL(/\/transactions\/recurring$/);
    await expect(page.getByText('Chưa có lịch định kỳ')).toBeVisible();
    await shot('empty');

    await activate(
      page.getByRole('button', { name: 'Thêm lịch định kỳ' }).first(),
      viewport,
    );
    const form = page.getByRole('dialog', { name: 'Thêm lịch định kỳ' });
    await form.getByLabel('Số tiền').fill('7000000');
    await form.getByLabel('Tên giao dịch').fill('Tiền nhà');
    const pick = async (field: RegExp, option: string) => {
      await activate(form.getByRole('button', { name: field }), viewport);
      await activate(
        page.getByRole('option', { name: option, exact: true }),
        viewport,
      );
    };
    await pick(/^Danh mục/, 'Ăn uống');
    await pick(/^Ngày trong tháng/, 'Ngày 5');
    await shot('form');
    await activate(form.getByRole('button', { name: 'Lưu lịch' }), viewport);

    const row = page.getByRole('button', { name: /Tiền nhà/ });
    await expect(row).toContainText('Hằng tháng · ngày 5');
    await expect(row).toContainText(/Lần tới \d{2}\/\d{2}\/\d{4}/);
    await expect(form).toHaveCount(0);
    expect(await rulesOf(page, workspaceId)).toMatchObject([
      {
        amount: '7000000',
        rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
        status: 'active',
        title: 'Tiền nhà',
      },
    ]);

    const sheet = page.getByRole('dialog', { name: 'Sửa lịch định kỳ' });
    await activate(row, viewport);
    await shot('edit');
    await activate(sheet.getByRole('button', { name: 'Tạm dừng' }), viewport);
    await expect(sheet).toHaveCount(0);
    await expect(row).toContainText('Tạm dừng');
    expect((await rulesOf(page, workspaceId))[0]!.status).toBe('paused');
    await shot('paused');
    const chip = (label: RegExp) =>
      page
        .getByRole('group', { name: 'Lọc theo trạng thái' })
        .getByRole('button', { name: label });
    await activate(chip(/^Đang chạy/), viewport);
    await expect(page.getByText('Không có lịch thuộc nhóm này')).toBeVisible();
    await activate(chip(/^Tạm dừng/), viewport);
    await expect(row).toHaveCount(1);
    await activate(chip(/^Tất cả/), viewport);
    expect(
      await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      ),
      'horizontal overflow',
    ).toBe(0);

    await activate(row, viewport);
    await activate(sheet.getByRole('button', { name: 'Tiếp tục' }), viewport);
    await expect(sheet).toHaveCount(0);
    await expect(row).toContainText('Lần tới');
    expect((await rulesOf(page, workspaceId))[0]!.status).toBe('active');

    await activate(row, viewport);
    await sheet.getByLabel('Số tiền').fill('7500000');
    await activate(
      sheet.getByRole('button', { name: 'Lưu thay đổi' }),
      viewport,
    );
    await expect(sheet).toHaveCount(0);
    await expect(row).toContainText('7.500.000');
    expect((await rulesOf(page, workspaceId))[0]!.amount).toBe('7500000');
    await shot('list');

    await activate(row, viewport);
    await activate(sheet.getByRole('button', { name: 'Xóa lịch' }), viewport);
    const confirm = page.getByRole('alertdialog', {
      name: 'Xóa lịch “Tiền nhà”?',
    });
    await expect(confirm).toBeVisible();
    await shot('delete');
    // Nothing is deleted before the confirmation.
    expect(await rulesOf(page, workspaceId)).toHaveLength(1);
    await activate(
      confirm.getByRole('button', { name: 'Xóa lịch', exact: true }),
      viewport,
    );
    await expect(page.getByText('Chưa có lịch định kỳ')).toBeVisible();
    expect(await rulesOf(page, workspaceId)).toEqual([]);

    // The way back: the breadcrumb, or the tab on a phone (ADR-084).
    await activate(
      viewport.width < 600
        ? page
            .getByRole('main')
            .getByRole('navigation', { name: 'Giao dịch', exact: true })
            .getByRole('link', { name: 'Giao dịch', exact: true })
        : page
            .getByRole('navigation', { name: 'Đường dẫn' })
            .getByRole('link', { name: 'Giao dịch' }),
      viewport,
    );
    await expect(page).toHaveURL(/\/transactions$/);
  }
});
