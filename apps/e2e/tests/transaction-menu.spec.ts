import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// A category of one's own, a copy of a transaction, and a rule made from one,
// against the real API (ADR-062).

const rows = (page: Page, title: string) =>
  page
    .getByRole('list', { name: 'Danh sách giao dịch' })
    .getByRole('button')
    .filter({ has: page.getByText(title, { exact: true }) });

const addForm = (page: Page) =>
  page.getByRole('dialog', { name: 'Thêm giao dịch' });

async function openAddForm(page: Page) {
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Thêm giao dịch' })
    .first()
    .click();
  await expect(addForm(page)).toBeVisible();
}

async function askForCategory(page: Page, name: string) {
  await addForm(page)
    .getByRole('button', { name: /^Danh mục/ })
    .click();
  await page.getByRole('option', { name: 'Tạo danh mục mới' }).click();
  const form = page.getByRole('dialog', { name: 'Tạo danh mục mới' });
  await form.getByLabel('Tên danh mục').fill(name);
  await form.getByRole('button', { name: 'Tạo danh mục', exact: true }).click();
  return form;
}

async function chooseFromRow(page: Page, title: string, item: string) {
  // A day is a list item too; the row is the innermost one with the title.
  await page
    .getByRole('list', { name: 'Danh sách giao dịch' })
    .getByRole('listitem')
    .filter({ has: page.getByText(title, { exact: true }) })
    .last()
    .getByRole('button', { name: 'Thao tác' })
    .click();
  await page.getByRole('menuitem', { name: item }).click();
}

test('a new category, a copy, and a rule from a transaction', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.191' });
  await signUp(page, request);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/transactions');

  await test.step('create a category from the picker and use it', async () => {
    await openAddForm(page);
    await addForm(page).getByLabel('Số tiền').fill('250000');
    await addForm(page).getByLabel('Tên giao dịch').fill('Cát cho mèo');
    const category = await askForCategory(page, 'Thú cưng');
    await expect(category).toBeHidden();
    await expect(
      addForm(page).getByRole('button', { name: /^Danh mục/ }),
    ).toHaveText('Thú cưng');
    await addForm(page).getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(addForm(page)).toBeHidden();
    await expect(rows(page, 'Cát cho mèo')).toContainText('Thú cưng');
  });

  await test.step('a repeated name is refused', async () => {
    await openAddForm(page);
    const category = await askForCategory(page, 'THÚ CƯNG');
    await expect(category.getByText('Đã có danh mục cùng tên.')).toBeVisible();
    await category.getByRole('button', { name: 'Hủy' }).click();
    await expect(category).toBeHidden();
    await addForm(page).getByRole('button', { name: 'Hủy' }).click();
    await expect(addForm(page)).toBeHidden();
  });

  await test.step('duplicate the transaction and save the copy', async () => {
    await chooseFromRow(page, 'Cát cho mèo', 'Nhân bản');
    await expect(addForm(page).getByLabel('Tên giao dịch')).toHaveValue(
      'Cát cho mèo',
    );
    await addForm(page).getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(addForm(page)).toBeHidden();
    await expect(rows(page, 'Cát cho mèo')).toHaveCount(2);
  });

  await test.step('make a monthly rule from the transaction', async () => {
    await chooseFromRow(page, 'Cát cho mèo', 'Tạo lịch định kỳ');
    const form = page.getByRole('dialog', { name: 'Thêm lịch định kỳ' });
    const day = form.getByRole('button', { name: /^Ngày trong tháng/ });
    // After the 28th the form asks for the day.
    if ((await day.textContent()) === 'Chọn ngày') {
      await day.click();
      await page.getByRole('option', { name: 'Ngày 28', exact: true }).click();
    }
    // From tomorrow, so that the transaction of today is not recorded again.
    const tomorrow = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(Date.now() + 86_400_000);
    await expect(
      form.getByRole('button', { name: /^Bắt đầu từ/ }),
    ).toContainText(tomorrow);
    await form.getByRole('button', { name: 'Lưu lịch' }).click();
    await expect(form).toBeHidden();
    await page.goto('/transactions/recurring');
    await expect(
      page.getByRole('list', { name: 'Lịch định kỳ' }).getByText('Cát cho mèo'),
    ).toBeVisible();
  });
});
