import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// A balance set in Sửa ví is recorded as an adjustment, which is only ever
// deleted, against the real API (ADR-067).

const walletForm = (page: Page, name: 'Thêm ví' | 'Sửa ví') =>
  page.getByRole('dialog', { name, exact: true });

const walletRow = (page: Page, name: string) =>
  page
    .getByRole('list', { name: 'Đang dùng' })
    .getByRole('listitem')
    .filter({ hasText: name });

// The list holds one item for each day, and in it the rows of that day.
const rows = (page: Page) =>
  page
    .getByRole('list', { name: 'Danh sách giao dịch' })
    .getByRole('list')
    .getByRole('listitem');

const adjustments = (page: Page) =>
  rows(page).filter({ hasText: 'Điều chỉnh số dư' });

/** The card of a month figure, by the start of its label. */
const figure = (page: Page, label: RegExp) =>
  page.getByRole('main').getByText(label).locator('..');

async function setBalance(page: Page, name: string, balance: string) {
  await page
    .getByRole('button', { name: new RegExp(`^Sửa ví ${name}`) })
    .click();
  const form = walletForm(page, 'Sửa ví');
  await form.getByLabel('Số dư hiện tại').fill(balance);
  await form.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(form).toBeHidden();
}

test('a balance set up and down, and an adjustment deleted and undone', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.215' });
  await signUp(page, request);
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step('add a bank wallet and an expense', async () => {
    await page.goto('/wallets');
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Thêm ví', exact: true })
      .click();
    const form = walletForm(page, 'Thêm ví');
    await form.getByLabel('Tên ví').fill('Techcombank');
    await form.getByLabel('Số dư ban đầu').fill('5000000');
    await form.getByRole('button', { name: 'Thêm ví', exact: true }).click();
    await expect(form).toBeHidden();

    await page.goto('/transactions');
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Thêm giao dịch' })
      .first()
      .click();
    const add = page.getByRole('dialog', { name: 'Thêm giao dịch' });
    await add.getByLabel('Số tiền').fill('250000');
    await add.getByLabel('Tên giao dịch').fill('Bữa trưa');
    await add.getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(add).toBeHidden();
    await expect(figure(page, /^Chi tháng/)).toContainText('250.000');
  });

  await test.step('set the balance up, then down', async () => {
    await page.goto('/wallets');
    await setBalance(page, 'Techcombank', '7000000');
    await expect(walletRow(page, 'Techcombank')).toContainText('7.000.000');
    await setBalance(page, 'Techcombank', '6250000');
    await expect(walletRow(page, 'Techcombank')).toContainText('6.250.000');
  });

  await test.step('two adjustments stand beside the figures', async () => {
    await page.goto('/transactions');
    await expect(adjustments(page)).toHaveCount(2);
    await expect(
      adjustments(page).filter({ hasText: 'Điều chỉnh tăng' }),
    ).toContainText('2.000.000');
    await expect(
      adjustments(page).filter({ hasText: 'Điều chỉnh giảm' }),
    ).toContainText('750.000');
    await expect(figure(page, /^Thu tháng/)).toContainText('0 khoản');
    await expect(figure(page, /^Chi tháng/)).toContainText('250.000');
    await expect(figure(page, /^Chi tháng/)).toContainText('1 khoản');
  });

  const down = () => adjustments(page).filter({ hasText: 'Điều chỉnh giảm' });
  async function openMenu(label: string) {
    await adjustments(page)
      .filter({ hasText: label })
      .getByRole('button', { name: 'Thao tác' })
      .click();
    const menu = page.getByRole('menu', { name: 'Thao tác' });
    await expect(menu.getByRole('menuitem')).toHaveText(['Xóa giao dịch']);
    return menu;
  }

  await test.step('each of them offers only delete', async () => {
    const menu = await openMenu('Điều chỉnh tăng');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });

  async function removeDown() {
    const menu = await openMenu('Điều chỉnh giảm');
    const removed = page.waitForResponse(
      (response) => response.request().method() === 'DELETE' && response.ok(),
    );
    await menu.getByRole('menuitem', { name: 'Xóa giao dịch' }).click();
    await removed;
    await expect(down()).toHaveCount(0);
  }

  await test.step('delete one and undo it', async () => {
    await removeDown();
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(adjustments(page)).toHaveCount(2);
    await page.goto('/wallets');
    await expect(walletRow(page, 'Techcombank')).toContainText('6.250.000');
  });

  await test.step('a deleted one leaves the balance', async () => {
    await page.goto('/transactions');
    await removeDown();
    await page.goto('/wallets');
    await expect(walletRow(page, 'Techcombank')).toContainText('7.000.000');
  });
});

test('an adjustment on a phone is deleted from its detail', async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.216' });
  await signUp(page, request);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/wallets');
  await setBalance(page, 'Tiền mặt', '100000');
  await page.goto('/transactions');
  await adjustments(page).getByRole('button').first().click();
  const detail = page.getByRole('dialog', { name: 'Chi tiết giao dịch' });
  await expect(detail).toContainText('Điều chỉnh tăng');
  await expect(detail.getByRole('button', { name: /Sửa/ })).toHaveCount(0);
  await expect(
    detail.getByRole('button', { name: 'Thao tác khác' }),
  ).toHaveCount(0);

  await detail.getByRole('button', { name: /Xóa/ }).click();
  await expect(adjustments(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(adjustments(page)).toHaveCount(1);
});
