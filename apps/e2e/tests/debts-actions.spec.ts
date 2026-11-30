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
    await expect(page.getByText('Chưa có khoản nợ nào')).toBeVisible();

    // A card on a new wallet.
    await press('Thêm khoản nợ');
    await fill('Tên khoản nợ', 'Thẻ VIB');
    await fill('Tên ví thẻ', 'VIB Visa');
    await fill('Hạn mức thẻ', '30tr');
    await fill('Dư nợ hiện tại', '6.420.000');
    await fill('Lãi suất (%/năm)', '28');
    await fill(/^Trả tối thiểu/, '640k');
    await form.getByLabel('Ngày sao kê').selectOption('20');
    await form.getByLabel('Ngày đến hạn').selectOption('5');
    await shot('add-form');
    await expectNoSidewaysScroll(page);
    await press('Lưu', form);
    await expect(form).toHaveCount(0);

    // A smaller loan, which Snowball pays first.
    await press('Thêm khoản nợ');
    await form.getByLabel('Loại nợ').selectOption('personal');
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
    await press(
      phone ? 'Trả thêm mỗi tháng · 0 ₫' : 'Đổi số tiền trả thêm mỗi tháng',
    );
    await fill('Số tiền trả thêm mỗi tháng', '500k');
    await press('Lưu', form);
    await expect(form).toHaveCount(0);
    if (phone) {
      await expect(
        page.getByRole('button', { name: 'Trả thêm mỗi tháng · 500.000 ₫' }),
      ).toBeVisible();
    } else {
      await expect(page.getByText(/^Thêm 500\.000 ₫/)).toBeVisible();
    }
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
    await press('Xóa', confirm);
    await expect(page).toHaveURL(/\/debts$/);
    await expect(list.getByRole('link')).toHaveText(['Vay anh Tuấn']);
  }
});
