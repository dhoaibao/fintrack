import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// Wallets of one's own: add, leave out of the totals, order by keyboard, and add
// from a picker, against the real API (ADR-065).

const walletForm = (page: Page, name: 'Thêm ví' | 'Sửa ví') =>
  page.getByRole('dialog', { name, exact: true });

const rows = (page: Page) =>
  page.getByRole('list', { name: 'Đang dùng' }).getByRole('listitem');

const figure = (page: Page, name: string | RegExp) =>
  page.getByRole('region', { name });

const cards = (page: Page) =>
  page.getByRole('list', { name: 'Ví', exact: true }).getByRole('listitem');

async function addWallet(page: Page, fill: (form: Locator) => Promise<void>) {
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Thêm ví', exact: true })
    .click();
  const form = walletForm(page, 'Thêm ví');
  await fill(form);
  await form.getByRole('button', { name: 'Thêm ví', exact: true }).click();
  await expect(form).toBeHidden();
}

test('wallets of one’s own, their order, and a wallet from a picker', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.211' });
  await signUp(page, request);
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step('open "Quản lý ví" from the overview', async () => {
    await page.getByRole('link', { name: 'Quản lý ví' }).click();
    await expect(page).toHaveURL('/wallets');
    await expect(rows(page)).toHaveCount(1);
  });

  await test.step('add a bank wallet and a savings wallet', async () => {
    await addWallet(page, async (form) => {
      await form.getByLabel('Tên ví').fill('Techcombank');
      await form.getByLabel('Số dư ban đầu').fill('5000000');
    });
    await addWallet(page, async (form) => {
      await form.getByRole('radio', { name: 'Tiết kiệm' }).click();
      await form.getByLabel('Tên ví').fill('Vietcombank');
      await form.getByLabel('4 số cuối').fill('0931');
      await form.getByRole('radio', { name: 'Cam' }).click();
      await form.getByLabel('Số dư ban đầu').fill('56820000');
    });
    await expect(rows(page)).toContainText([
      'Tiền mặt',
      'Techcombank',
      'Vietcombank',
    ]);
    await expect(figure(page, 'Tổng tài sản · 3 ví')).toContainText(
      '61.820.000',
    );
    await expect(figure(page, 'Tiền dùng hằng ngày')).toContainText(
      '5.000.000',
    );
    await expect(figure(page, 'Tiết kiệm')).toContainText('56.820.000');
  });

  await test.step('leave a wallet out of the totals', async () => {
    await page.getByRole('button', { name: 'Sửa ví Techcombank' }).click();
    const form = walletForm(page, 'Sửa ví');
    await form.getByRole('switch', { name: 'Tính vào tổng tài sản' }).click();
    await form.getByRole('button', { name: 'Lưu' }).click();
    await expect(form).toBeHidden();
    await expect(figure(page, 'Tổng tài sản · 2 ví')).toContainText(
      '56.820.000',
    );
    await expect(figure(page, 'Tiền dùng hằng ngày')).not.toContainText(
      '5.000.000',
    );
    await expect(figure(page, 'Tiết kiệm')).toContainText('56.820.000');
    await expect(rows(page).nth(1)).toContainText(
      'Không tính vào tổng tài sản',
    );
  });

  await test.step('move a wallet to the top by keyboard', async () => {
    const said = (text: string) =>
      expect(page.getByText(text, { exact: true })).toBeAttached();
    await page
      .getByRole('button', { name: 'Đổi vị trí ví Vietcombank' })
      .focus();
    await page.keyboard.press('Space');
    // Picked up, which is said as being over its own place.
    await said('Vietcombank đang ở vị trí 3 trên 3.');
    await page.keyboard.press('ArrowUp');
    await said('Vietcombank đang ở vị trí 2 trên 3.');
    await page.keyboard.press('ArrowUp');
    await said('Vietcombank đang ở vị trí 1 trên 3.');
    const saved = page.waitForResponse(
      (response) => response.url().endsWith('/wallets/order') && response.ok(),
    );
    await page.keyboard.press('Space');
    await saved;
    await page.reload();
    await expect(rows(page)).toContainText([
      'Vietcombank',
      'Tiền mặt',
      'Techcombank',
    ]);
  });

  await test.step('the cards follow the order, color, and digits', async () => {
    await page.goto('/');
    await expect(cards(page)).toContainText([
      'Vietcombank',
      'Tiền mặt',
      'Techcombank',
    ]);
    await expect(cards(page).first()).toContainText('•••• 0931');
    await expect(cards(page).first()).toHaveClass(/\bbg-wallet-orange\b/);
    await expect(page.getByText('Tổng tài sản · 2 ví')).toBeVisible();
  });

  await test.step('add a wallet from the picker of the add form', async () => {
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Thêm giao dịch' })
      .first()
      .click();
    const add = page.getByRole('dialog', { name: 'Thêm giao dịch' });
    const picker = add.getByRole('button', { name: /^Ví/ });
    await expect(picker).toContainText('Vietcombank');
    await add.getByLabel('Tên giao dịch').fill('Cà phê');
    await picker.click();
    await expect(page.getByRole('option')).toContainText([
      'Vietcombank',
      'Tiền mặt',
      'Techcombank',
      'Thêm ví',
    ]);
    await page.getByRole('option', { name: 'Thêm ví' }).click();
    const form = walletForm(page, 'Thêm ví');
    await form.getByRole('radio', { name: 'Ví điện tử' }).click();
    await form.getByLabel('Tên ví').fill('MoMo');
    await form.getByRole('button', { name: 'Thêm ví', exact: true }).click();
    await expect(form).toBeHidden();
    await expect(picker).toContainText('MoMo');
    await expect(picker).toBeFocused();
    await expect(add.getByLabel('Tên giao dịch')).toHaveValue('Cà phê');
    await add.getByRole('button', { name: 'Hủy' }).click();
    await expect(add).toBeHidden();
  });

  await test.step('the new wallet is last and counted', async () => {
    await page.goto('/wallets');
    await expect(rows(page)).toContainText([
      'Vietcombank',
      'Tiền mặt',
      'Techcombank',
      'MoMo',
    ]);
    await expect(figure(page, 'Tổng tài sản · 3 ví')).toBeVisible();
  });
});
