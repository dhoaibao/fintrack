import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// AC-7 of the transactions run (ADR-049): the redesigned screen against the
// real API at its three widths.

// The tests have no DOM types, so the page gets its code as text.
const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

const row = (page: Page, title: string) =>
  page
    .getByRole('list', { name: 'Danh sách giao dịch' })
    .getByRole('button')
    .filter({ has: page.getByText(title, { exact: true }) });

async function add(
  page: Page,
  title: string,
  amount: string,
  category: string,
) {
  const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
  await form.getByLabel('Số tiền').fill(amount);
  await form.getByLabel('Tên giao dịch').fill(title);
  await form.getByRole('button', { name: /^Danh mục/ }).click();
  await page.getByRole('option', { name: category }).click();
  await form.getByRole('button', { name: 'Lưu giao dịch' }).click();
  await expect(form).toBeHidden();
  await expect(row(page, title)).toHaveCount(1);
}

async function searchActs(page: Page) {
  // The side's search from 768px (ADR-084), the header's on a phone.
  await page.getByRole('button', { name: 'Tìm kiếm' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Tìm nhanh' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Tìm nhanh' })).toBeHidden();
}

test('the transactions act at 1440, 1024, and 390px', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.99' });
  await signUp(page, request);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/transactions');

  await test.step('add two transactions with the new fields', async () => {
    const open = () =>
      page
        .getByRole('main')
        .getByRole('button', { name: 'Thêm giao dịch' })
        .first()
        .click();
    await open();
    await add(page, 'Phở bò', '65000', 'Ăn uống');
    await open();
    await add(page, 'Xe buýt', '7000', 'Di chuyển');
    await expect(page.getByText(/2 giao dịch trên 1 ví/)).toBeVisible();
    await expect.poll(() => overflow(page)).toBe(0);
  });

  await test.step('"Lọc" narrows the rows and lets them go', async () => {
    await page.getByRole('button', { name: 'Lọc', exact: true }).click();
    const layer = page.getByRole('dialog', { name: 'Lọc' });
    // The layer keeps 8px from every edge of the window.
    await expect
      .poll(async () => {
        const box = (await layer.boundingBox())!;
        return Math.min(
          box.x,
          box.y,
          1440 - (box.x + box.width),
          900 - (box.y + box.height),
        );
      })
      .toBeGreaterThanOrEqual(8);
    await layer.getByRole('checkbox', { name: /Di chuyển/ }).check();
    await layer.getByRole('button', { name: 'Áp dụng · 1 giao dịch' }).click();
    await expect(row(page, 'Phở bò')).toHaveCount(0);
    await expect(row(page, 'Xe buýt')).toHaveCount(1);
    await page.getByRole('button', { name: 'Xóa tất cả' }).click();
    await expect(row(page, 'Phở bò')).toHaveCount(1);
  });

  await test.step('delete from the detail card, and undo', async () => {
    await row(page, 'Xe buýt').click();
    const detail = page.getByRole('region', { name: 'Chi tiết giao dịch' });
    await expect.poll(() => overflow(page)).toBe(0);
    await detail.getByRole('button', { name: 'Xóa giao dịch' }).click();
    await expect(row(page, 'Xe buýt')).toHaveCount(0);
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(row(page, 'Xe buýt')).toHaveCount(1);
  });

  await test.step('the month steps back and forward, and search acts', async () => {
    await page.getByRole('button', { name: 'Tháng trước' }).click();
    await expect(
      page.getByRole('heading', { name: 'Chưa có giao dịch nào' }),
    ).toBeVisible();
    await searchActs(page);
    await page.getByRole('button', { name: 'Tháng sau' }).click();
    await expect(row(page, 'Phở bò')).toHaveCount(1);
    await searchActs(page);
  });

  await test.step('at 1024px the card stands beside the table', async () => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await row(page, 'Phở bò').click();
    await expect(
      page.getByRole('region', { name: 'Chi tiết giao dịch' }),
    ).toBeVisible();
    await expect.poll(() => overflow(page)).toBe(0);
    await page.getByRole('button', { name: 'Đóng chi tiết' }).click();
  });

  await test.step('below 1024px holding the add opens quick add', async () => {
    await page.setViewportSize({ width: 900, height: 800 });
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Thêm giao dịch' })
      .first()
      .hover();
    await page.mouse.down();
    const quick = page.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
    await expect(quick).toBeVisible();
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await expect(quick).toBeHidden();
  });

  await test.step('on a phone the detail covers the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => overflow(page)).toBe(0);
    await searchActs(page);
    await page
      .getByRole('main')
      .getByRole('button', { name: /^Thông báo/ })
      .click();
    await expect(page.getByRole('dialog', { name: 'Thông báo' })).toBeVisible();
    await page.keyboard.press('Escape');

    await row(page, 'Phở bò').click();
    const detail = page.getByRole('dialog', { name: 'Chi tiết giao dịch' });
    await expect(detail).toBeVisible();
    await detail.getByRole('button', { name: 'Quay lại' }).click();
    await expect(detail).toBeHidden();

    await page
      .getByRole('navigation', { name: 'Điều hướng dưới' })
      .getByRole('button', { name: 'Thêm giao dịch' })
      .click();
    await add(page, 'Cơm tấm', '45000', 'Ăn uống');
    await expect.poll(() => overflow(page)).toBe(0);
  });
});
