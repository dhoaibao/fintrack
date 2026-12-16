import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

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

/** Opens a dropdown of a form and picks one of its options. */
async function choose(
  page: Page,
  form: Locator,
  field: string,
  option: string,
  viewport: { width: number },
) {
  await activate(
    form.getByRole('button', { name: new RegExp(`^${field} `) }),
    viewport,
  );
  await activate(
    page.getByRole('option', { name: option, exact: true }),
    viewport,
  );
}

/** The owner's actions of S06 against the real API at both widths. */
test('the owner runs a debt from start to end at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, ip: '198.51.100.131' },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.132' },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    const phone = viewport.width < 600;
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);

    const form = page.getByRole('dialog');
    const press = (label: string, within: Locator = page.locator('body')) =>
      activate(
        within.getByRole('button', { name: label, exact: true }).first(),
        viewport,
      );
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-${what}.png`),
        animations: 'disabled',
        fullPage: true,
      });
    const fill = async (label: string | RegExp, text: string) =>
      form.getByLabel(label).fill(text);

    await page.goto('/debts');
    await expect(
      page.getByRole('heading', { name: 'Không có khoản nợ nào' }),
    ).toBeVisible();

    // A card on a new wallet.
    await press('Thêm khoản nợ');
    await fill('Tên khoản nợ', 'Thẻ VIB');
    await fill('Tên ví thẻ', 'VIB Visa');
    await fill('Hạn mức thẻ', '30tr');
    await fill('Dư nợ hiện tại', '6.420.000');
    await fill('Lãi suất (%/năm)', '28');
    await fill(/^Trả tối thiểu/, '640k');
    await choose(page, form, 'Ngày sao kê', 'Ngày 20', viewport);
    await choose(page, form, 'Ngày đến hạn', 'Ngày 5', viewport);
    await shot('add-form');
    await expectNoSidewaysScroll(page);
    await press('Lưu', form);
    await expect(form).toHaveCount(0);

    // A smaller loan, which Snowball pays first.
    await press('Thêm khoản nợ');
    await activate(form.getByRole('radio', { name: 'Vay cá nhân' }), viewport);
    await fill('Tên khoản nợ', 'Vay anh Tuấn');
    await fill('Số tiền vay ban đầu', '2tr');
    await fill('Dư nợ hiện tại', '2tr');
    await fill('Lãi suất (%/năm)', '0');
    await press('Lưu', form);
    await expect(form).toHaveCount(0);

    const list = page.getByRole('list', { name: 'Các khoản nợ' });
    await expect(list.getByRole('link')).toHaveText([
      'Thẻ VIB',
      'Vay anh Tuấn',
    ]);

    // Switching the strategy changes the order.
    if (phone) {
      await press('Snowball', page.getByRole('group', { name: 'Chiến lược' }));
    } else {
      await press('Dùng chiến lược Snowball');
    }
    await expect(list.getByRole('link')).toHaveText([
      'Vay anh Tuấn',
      'Thẻ VIB',
    ]);

    // The extra amount.
    const extra = (saved: string) =>
      phone
        ? `Trả thêm mỗi tháng · ${saved} ₫`
        : 'Đổi số tiền trả thêm mỗi tháng';
    await press(extra('0'));
    await fill('Số tiền trả thêm mỗi tháng', '500k');
    await press('Lưu', form);
    await expect(form).toHaveCount(0);
    if (!phone) {
      await expect(
        page.getByText('500.000₫', { exact: true }).first(),
      ).toBeVisible();
    }
    // For the saved amount, the form's own month is the month of the view.
    await press(extra('500.000'));
    const months = form.locator('dd');
    await expect(months).toHaveCount(2);
    await expect(months.nth(1)).toHaveText(await months.nth(0).innerText());
    await shot('plan-form');
    await expectNoSidewaysScroll(page);
    await press('Hủy', form);
    await expect(form).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await shot('list');

    // Paying the card lowers what it owes and shows among the transactions.
    await activate(list.getByRole('link', { name: 'Thẻ VIB' }), viewport);
    await press('Ghi nhận đã trả');
    await expect(form.getByLabel('Số tiền đã trả')).toHaveValue('6.420.000');
    await fill('Số tiền đã trả', '640k');
    await shot('payment');
    await expectNoSidewaysScroll(page);
    await press('Ghi nhận', form);
    await expect(form).toHaveCount(0);
    await expect(
      page.getByText(/^640\.000 ₫ · \d\d\/\d\d$/).first(),
    ).toBeVisible();
    await expect(
      page.getByText('5.780.000₫', { exact: true }).first(),
    ).toBeVisible();

    await page.goto('/transactions');
    await expect(page.getByText('Thẻ VIB').first()).toBeVisible();

    // Stating the owed amount, then deleting the debt.
    await page.goto('/debts');
    await activate(list.getByRole('link', { name: 'Thẻ VIB' }), viewport);
    await press('Sửa khoản nợ');
    await fill('Dư nợ hiện tại', '5tr');
    await shot('edit-form');
    await press('Lưu', form);
    await expect(form).toHaveCount(0);
    await expect(
      page.getByText('5.000.000₫', { exact: true }).first(),
    ).toBeVisible();

    await press('Sửa khoản nợ');
    await press('Xóa khoản nợ', form);
    const confirm = page.getByRole('alertdialog');
    await shot('delete');
    await press('Xóa khoản nợ', confirm);
    await expect(page).toHaveURL(/\/debts$/);
    await expect(list.getByRole('link')).toHaveText(['Vay anh Tuấn']);
  }
});

/** The schedule of a debt (ADR-074) against the real API at both widths. */
test('the owner gives a debt a payment schedule at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, ip: '198.51.100.133' },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.134' },
  ];
  // The workspace's own day, which the form and the dates are counted from.
  const todayIn = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      ...options,
    }).format(new Date());
  const dayMonth = todayIn({ day: '2-digit', month: '2-digit' });
  const fullDate = todayIn({
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    const phone = viewport.width < 600;
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);

    const form = page.getByRole('dialog');
    const press = (label: string, within: Locator = page.locator('body')) =>
      activate(
        within.getByRole('button', { name: label, exact: true }).first(),
        viewport,
      );
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-schedule-${what}.png`),
        animations: 'disabled',
        fullPage: true,
      });
    const fill = async (label: string | RegExp, text: string) =>
      form.getByLabel(label).fill(text);

    // A card at 0% that owes more than its first bill.
    await page.goto('/debts');
    await press('Thêm khoản nợ');
    await fill('Tên khoản nợ', 'Shopee SPayLater');
    await fill('Tên ví thẻ', 'SPayLater');
    await fill('Hạn mức thẻ', '20tr');
    await fill('Dư nợ hiện tại', '1.158.619');
    await fill('Lãi suất (%/năm)', '0');
    await fill(/^Trả tối thiểu/, '941.700');
    await choose(page, form, 'Ngày sao kê', 'Ngày 14', viewport);
    await choose(page, form, 'Ngày đến hạn', 'Ngày 10', viewport);
    await press('Lưu', form);
    await expect(form).toHaveCount(0);

    const list = page.getByRole('list', { name: 'Các khoản nợ' });
    await activate(
      list.getByRole('link', { name: 'Shopee SPayLater' }),
      viewport,
    );
    await expect(page.getByText('Chưa có lịch trả')).toBeVisible();

    // One bill today, so the date is a chip away.
    await press('Sửa lịch');
    await expect(
      page.getByRole('dialog', { name: 'Sửa lịch trả · Shopee SPayLater' }),
    ).toBeVisible();
    await press('Thêm kỳ', form);
    const line = form.getByRole('group', { name: 'Kỳ 1' });
    await activate(line.getByRole('button', { name: /^Ngày trả/ }), viewport);
    await activate(
      page.getByRole('button', { name: 'Hôm nay', exact: true }),
      viewport,
    );
    if (phone) {
      await activate(
        page.getByRole('button', { name: /^Chọn \d\d\/\d\d$/ }),
        viewport,
      );
    }
    await line.getByLabel('Số tiền').fill('941.700');
    await shot('form');
    await expectNoSidewaysScroll(page);
    await press('Lưu lịch', form);
    await expect(form).toHaveCount(0);

    // The page shows the row, and the due card asks for it alone.
    await expect(page.getByText(`${fullDate}`).first()).toBeVisible();
    await expect(page.getByText('Còn 941.700 ₫')).toBeVisible();
    await expect(page.getByText('Ngày đến hạn')).toBeVisible();
    if (!phone) {
      await expect(
        page.getByText(`Đến hạn ${dayMonth}`, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText('Trả 941.700 ₫ theo lịch trả.'),
      ).toBeVisible();
    }
    await shot('page');
    await expectNoSidewaysScroll(page);

    // A payment starts from the row, not from all that the card owes.
    await press('Ghi nhận đã trả');
    await expect(form.getByLabel('Số tiền đã trả')).toHaveValue('941.700');
    await press('Hủy', form);
    await expect(form).toHaveCount(0);

    // The list says when the next bill is.
    await page.goto('/debts');
    if (!phone) {
      await expect(list).toContainText(`941.700 · Kỳ tới ${dayMonth}`);
    }
    await expectNoSidewaysScroll(page);
    await shot('list');
  }
});

/** A Trả sau (ADR-076) against the real API, at 1280 and 375px. */
test('the owner adds a Trả sau and enters its schedule at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    {
      name: 'desktop',
      viewport: { width: 1280, height: 900 },
      ip: '198.51.100.135',
    },
    {
      name: 'mobile',
      viewport: { width: 375, height: 812 },
      ip: '198.51.100.136',
    },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const phone = viewport.width < 600;

    const form = page.getByRole('dialog');
    const press = (label: string, within: Locator = page.locator('body')) =>
      activate(
        within.getByRole('button', { name: label, exact: true }).first(),
        viewport,
      );
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-later-${what}.png`),
        animations: 'disabled',
        fullPage: true,
      });

    await page.goto('/debts');
    await press('Thêm khoản nợ');
    await activate(form.getByRole('radio', { name: 'Trả sau' }), viewport);
    await expect(form.getByLabel('Lãi suất (%/năm)')).toHaveValue('0');
    await expect(form.getByLabel('Hạn mức thẻ')).toHaveCount(0);
    await expect(form.getByLabel('Ngày sao kê')).toHaveCount(0);
    await form.getByLabel('Tên khoản nợ').fill('Shopee SPayLater');
    await form.getByLabel('Tên ví trả sau').fill('SPayLater');
    // Left empty: the schedule below is what will be owed (ADR-099).
    await expect(
      form.getByLabel('Dư nợ hiện tại (không bắt buộc)'),
    ).toHaveValue('');
    await shot('form');
    await expectNoSidewaysScroll(page);
    await press('Lưu', form);

    // The same overlay asks for the schedule of the new debt.
    await expect(
      page.getByRole('dialog', { name: 'Sửa lịch trả · Shopee SPayLater' }),
    ).toBeVisible();
    await press('Thêm kỳ', form);
    const line = form.getByRole('group', { name: 'Kỳ 1' });
    await activate(line.getByRole('button', { name: /^Ngày trả/ }), viewport);
    await activate(
      page.getByRole('button', { name: 'Hôm nay', exact: true }),
      viewport,
    );
    if (phone) {
      await activate(
        page.getByRole('button', { name: /^Chọn \d\d\/\d\d$/ }),
        viewport,
      );
    }
    await line.getByLabel('Số tiền').fill('941.700');
    await shot('schedule');
    await expectNoSidewaysScroll(page);
    await press('Lưu lịch', form);
    await expect(form).toHaveCount(0);

    const list = page.getByRole('list', { name: 'Các khoản nợ' });
    await expect(
      list.getByRole('link', { name: 'Shopee SPayLater' }),
    ).toBeVisible();
    await expect(
      list.getByRole('listitem').filter({ hasText: 'Shopee SPayLater' }),
    ).toContainText('941.700');
    const listed = await page.request.get('/api/workspaces');
    const { workspaces } = (await listed.json()) as {
      workspaces: { id: string }[];
    };
    const stored = await page.request.get(
      `/api/workspaces/${workspaces[0]!.id}/debts`,
    );
    expect(await stored.json()).toMatchObject({ totals: { owed: '941700' } });
    await expect(
      page.getByRole('progressbar', { name: /Shopee SPayLater/ }),
    ).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await shot('list');
  }
});

/** A Trả sau purchase in installments (ADR-077), at 1280 and 375px. */
test('the owner buys on Trả sau in installments at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    {
      name: 'desktop',
      viewport: { width: 1280, height: 900 },
      ip: '198.51.100.137',
    },
    {
      name: 'mobile',
      viewport: { width: 375, height: 812 },
      ip: '198.51.100.138',
    },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);

    const form = page.getByRole('dialog');
    const press = (label: string, within: Locator = page.locator('body')) =>
      activate(
        within.getByRole('button', { name: label, exact: true }).first(),
        viewport,
      );
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-purchase-${what}.png`),
        animations: 'disabled',
        fullPage: true,
      });

    // A Trả sau with a bill day of the 24th, and no schedule yet.
    await page.goto('/debts');
    await press('Thêm khoản nợ');
    await activate(form.getByRole('radio', { name: 'Trả sau' }), viewport);
    await form.getByLabel('Tên khoản nợ').fill('Shopee SPayLater');
    await form.getByLabel('Tên ví trả sau').fill('SPayLater');
    await form.getByLabel('Dư nợ hiện tại').fill('0');
    await choose(page, form, 'Ngày phát hành hóa đơn', 'Ngày 24', viewport);
    await press('Lưu', form);
    await expect(
      page.getByRole('dialog', { name: 'Sửa lịch trả · Shopee SPayLater' }),
    ).toBeVisible();
    await press('Hủy', form);
    await expect(form).toHaveCount(0);

    await activate(
      page
        .getByRole('list', { name: 'Các khoản nợ' })
        .getByRole('link', { name: 'Shopee SPayLater' }),
      viewport,
    );
    await press('Mua trả sau');
    await expect(
      page.getByRole('dialog', { name: 'Mua trả sau · Shopee SPayLater' }),
    ).toBeVisible();
    await form.getByLabel('Tên món').fill('Tai nghe');
    await choose(page, form, 'Danh mục', 'Mua sắm', viewport);
    await form.getByLabel('Giá món').fill('300.000');
    await choose(page, form, 'Số kỳ', '3 kỳ', viewport);
    const amounts = form.getByLabel('Số tiền');
    await expect(amounts).toHaveCount(3);
    for (let line = 0; line < 3; line += 1) {
      await amounts.nth(line).fill('108.850');
    }
    await expect(form.getByText('26.550 ₫', { exact: true })).toBeVisible();
    await shot('form');
    await expectNoSidewaysScroll(page);
    await press('Lưu', form);
    await expect(form).toHaveCount(0);

    // Three rows of 108.850 and what is owed with the fee.
    const schedule = page
      .getByRole('heading', { name: 'Lịch trả' })
      .locator('xpath=../..');
    await expect(schedule.getByRole('listitem')).toHaveCount(3);
    await expect(
      page.getByText('326.550', { exact: false }).first(),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot('page');

    // Both expenses are among the transactions.
    await page.goto('/transactions');
    await expect(page.getByText('Tai nghe').first()).toBeVisible();
    await expect(
      page.getByText('Phí trả góp · Tai nghe').first(),
    ).toBeVisible();
  }
});
