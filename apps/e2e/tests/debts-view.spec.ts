import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

async function workspaceOf(page: Page) {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { workspaces: { id: string }[] };
  return body.workspaces[0]!.id;
}

async function walletOf(page: Page, workspaceId: string) {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/wallets`,
  );
  const body = (await response.json()) as { wallets: { id: string }[] };
  return body.wallets[0]!.id;
}

/** The debts of the S06 artboards, with one payment on the card. */
async function seedDebts(page: Page, workspaceId: string, walletId: string) {
  const base = `/api/workspaces/${workspaceId}/debts`;
  const create = async (data: object) => {
    const response = await page.request.post(base, { data });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json()) as {
      debts: { id: string; name: string }[];
    };
  };

  const first = await create({
    kind: 'credit_card',
    name: 'Thẻ tín dụng VIB',
    icon: 'card',
    aprBps: 2800,
    owed: '9710000',
    minPayment: '640000',
    statementDay: 20,
    dueDay: 5,
    newWallet: { name: 'VIB Visa', creditLimit: '30000000' },
  });
  await create({
    kind: 'installment',
    name: 'Vay mua xe máy',
    icon: 'vehicle',
    aprBps: 1200,
    owed: '17800000',
    principal: '30000000',
    lender: 'FE Credit',
    minPayment: '1650000',
    dueDay: 15,
  });
  await create({
    kind: 'installment',
    name: 'Trả góp laptop',
    icon: 'book',
    aprBps: 0,
    owed: '4000000',
    principal: '12000000',
    lender: 'Thế Giới Di Động',
    minPayment: '1000000',
    dueDay: 20,
  });
  await create({
    kind: 'personal',
    name: 'Vay anh Tuấn',
    icon: 'gift',
    aprBps: 0,
    owed: '2000000',
    principal: '2000000',
  });

  const paid = await page.request.post(
    `${base}/${first.debts[0]!.id}/payments`,
    { data: { amount: '3290000', walletId } },
  );
  expect(paid.status(), await paid.text()).toBe(201);
  const planned = await page.request.put(`${base}/plan`, {
    data: { strategy: 'avalanche', extraAmount: '500000' },
  });
  expect(planned.status(), await planned.text()).toBe(200);
}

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

/** S06 against the real API at both widths: the list, then one debt. */
test('debts show in order and open at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, ip: '198.51.100.121' },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.122' },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const walletId = await walletOf(page, workspaceId);

    await page.goto('/debts');
    await expect(
      page.getByRole('heading', { name: 'Không có khoản nợ nào' }),
    ).toBeVisible();

    await seedDebts(page, workspaceId, walletId);
    await page.reload();

    const list = page.getByRole('list', { name: 'Các khoản nợ' });
    await expect(list.getByRole('link')).toHaveText([
      'Thẻ tín dụng VIB',
      'Vay mua xe máy',
      'Trả góp laptop',
      'Vay anh Tuấn',
    ]);
    await expect(
      page.getByRole('img', { name: /Dư nợ giảm về 0 vào/ }),
    ).toBeVisible();
    // A phone lists rows; a wide screen draws a table.
    await expect(
      list.getByText(
        viewport.width < 600
          ? '28%/năm · ưu tiên #1'
          : 'Thẻ tín dụng · hạn mức 30 tr',
      ),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-list.png`),
      animations: 'disabled',
      fullPage: true,
    });

    await activate(
      list.getByRole('link', { name: 'Thẻ tín dụng VIB' }),
      viewport,
    );
    await expect(page).toHaveURL(/\/debts\/[0-9a-f-]{36}$/);
    await expect(page.getByText('Ưu tiên số 1 theo Avalanche')).toBeVisible();
    await expect(
      page.getByText('Đã dùng 21% hạn mức 30.000.000 ₫'),
    ).toBeVisible();
    await expect(page.getByText(/^3\.290\.000 ₫ · \d\d\/\d\d$/)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-detail.png`),
      animations: 'disabled',
      fullPage: true,
    });

    // A phone has a back button; a wide screen has the way above its title.
    await activate(
      viewport.width < 600
        ? page.getByRole('button', { name: 'Quay lại danh sách nợ' })
        : page.getByRole('main').getByRole('link', { name: 'Nợ', exact: true }),
      viewport,
    );
    await expect(list).toBeVisible();
  }
});
