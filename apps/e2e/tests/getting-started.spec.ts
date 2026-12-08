import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// AC-15 of docs/specs/ui-redesign-backend.md: the card shows the true steps of
// a workspace and goes once the three required ones are done (ADR-083).

const card = (page: Page) =>
  page.getByRole('region', { name: 'Bắt đầu với FinTrack' });

const step = (page: Page, name: string) =>
  card(page).getByRole('listitem').filter({ hasText: name });

test('a new account goes through the getting-started card', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.219' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, request);

  await test.step('a new workspace shows its steps', async () => {
    await page.goto('/');
    await expect(card(page)).toContainText('Đã xong 1/3 bước cần thiết');
    await expect(step(page, 'Tạo ví')).toContainText('Đã xong');
    await expect(step(page, 'Ghi giao dịch đầu tiên')).not.toContainText(
      'Đã xong',
    );
    await expect(step(page, 'Kết nối AI')).toContainText('Không bắt buộc');
  });

  await test.step('add a first transaction from the card', async () => {
    await card(page)
      .getByRole('button', { name: /^Ghi giao dịch đầu tiên/ })
      .click();
    const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
    await expect(form).toBeVisible();
    await form.getByRole('textbox', { name: 'Số tiền' }).fill('52k');
    await form.getByRole('textbox', { name: 'Tên giao dịch' }).fill('Bữa trưa');
    await form.getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(form).toBeHidden();
    await expect(step(page, 'Ghi giao dịch đầu tiên')).toContainText('Đã xong');
    await expect(card(page)).toContainText('Đã xong 2/3 bước cần thiết');
  });

  await test.step('choose a budget method through the card', async () => {
    await card(page)
      .getByRole('link', { name: /^Chọn phương pháp ngân sách/ })
      .click();
    await expect(page).toHaveURL(/\/budget$/);
    await page.getByLabel('Số tiền').fill('32000000');
    await page.getByRole('button', { name: /^6 chiếc lọ/ }).click();
    await page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' }).click();
    await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();
  });

  await test.step('the card is gone once the required steps are done', async () => {
    await page.goto('/');
    await expect(page.getByText('Tổng tài sản').first()).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  await test.step('a new workspace shows its own card', async () => {
    await page.getByRole('button', { name: /^Không gian: / }).click();
    await page
      .getByRole('menu', { name: 'Chọn không gian' })
      .getByRole('menuitem', { name: 'Tạo không gian mới' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Tạo không gian mới' });
    await dialog.getByLabel('Tên không gian').fill('Gia đình');
    await dialog.getByRole('button', { name: 'Tạo không gian' }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page)).toContainText('Đã xong 1/3 bước cần thiết');
  });
});

test('the card at 390px', async ({ page, request }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.220' });
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, request);
  await page.goto('/');

  await expect(card(page)).toContainText('Đã xong 1/3 bước cần thiết');
  for (const name of ['Ghi giao dịch đầu tiên', 'Chọn phương pháp ngân sách']) {
    const box = await step(page, name).boundingBox();
    expect(box, name).not.toBeNull();
    expect(Math.round(box!.height), `${name} height`).toBeGreaterThanOrEqual(
      44,
    );
  }
  const overflow = await page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow).toBe(0);
});
