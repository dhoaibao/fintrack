import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

/** The transactions that the signed-in user's API lists. */
async function listStored(page: Page) {
  const workspaces = await page.request.get('/api/workspaces');
  const body = (await workspaces.json()) as { workspaces: { id: string }[] };
  const response = await page.request.get(
    `/api/workspaces/${body.workspaces[0]!.id}/transactions`,
  );
  const list = (await response.json()) as {
    days: { transactions: Record<string, unknown>[] }[];
  };
  return list.days.flatMap((day) => day.transactions);
}

// AC-7 of the quick-add screens: docs/specs/phase-2-ai-quick-add.md.
test('quick add saves a sentence, marks the row, and undoes it', async ({
  page,
  request,
}) => {
  await signUp(page, request);
  const dialog = page.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
  const overview = page
    .getByRole('navigation', { name: 'Điều hướng', exact: true })
    .getByRole('link', { name: 'Tổng quan' });
  /** S07 through "Cài đặt" of the sidebar, without a reload (ADR-084). */
  const toProviders = async () => {
    await page
      .getByRole('navigation', { name: 'Điều hướng', exact: true })
      .getByRole('link', { name: 'Cài đặt' })
      .click();
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Nhà cung cấp AI/ })
      .click();
  };
  /** The number and the line under it of each card of the month, in order. */
  const figures = page
    .getByRole('region', { name: 'Số liệu trong tháng' })
    .locator('p');

  await test.step('the month starts without figures', async () => {
    await toProviders();
    await expect(figures).toHaveText([
      '0',
      '0 lượt tạo giao dịch thành công',
      'Chưa có',
      'Chưa có lượt nào được lưu trong tháng này',
      'Chưa có',
      'Dự phòng được dùng 0 lần',
    ]);
    await overview.click();
  });

  await test.step('parse a sentence', async () => {
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    const field = dialog.getByRole('textbox', { name: 'Câu cần nhập' });
    await expect(field).toBeFocused();
    await field.fill('cf 35k');
    await field.press('Control+Enter');
    await expect(dialog.getByText('1 khoản đã nhận ra')).toBeVisible();
  });

  await test.step('create the missing category on its chip and save', async () => {
    const save = dialog.getByRole('button', { name: 'Lưu 1 giao dịch' });
    await expect(save).toBeDisabled();
    const chip = dialog
      .getByRole('listitem', { name: 'cf' })
      .getByRole('button', { name: /^Danh mục/ });
    await chip.click();
    await page.getByRole('option', { name: 'Tạo danh mục mới' }).click();
    const form = page.getByRole('dialog', { name: 'Tạo danh mục mới' });
    await form.getByLabel('Tên danh mục').fill('Thú cưng');
    await form
      .getByRole('button', { name: 'Tạo danh mục', exact: true })
      .click();
    await expect(form).toBeHidden();
    await expect(chip).toHaveText('Thú cưng');
    await expect(chip).toBeFocused();
    await save.click();
    await expect(dialog).toBeHidden();
  });

  const row = page
    .getByRole('button')
    .filter({ has: page.getByText('AI', { exact: true }) });

  await test.step('the row is listed with its badge', async () => {
    await expect(page).toHaveURL('/transactions');
    await expect(row).toHaveCount(1);
    await expect(row.getByText('cf', { exact: true })).toBeVisible();
    await expect(row.locator('[data-money]')).toHaveText('−35.000₫');
    expect(await listStored(page)).toMatchObject([
      { amount: '35000', title: 'cf', source: 'quick_add' },
    ]);
  });

  await test.step('undo within the 8-second toast', async () => {
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(
      page.getByText('Đã hoàn tác 1 giao dịch').first(),
    ).toBeVisible();
    await expect(row).toHaveCount(0);
    expect(await listStored(page)).toEqual([]);
  });

  // AC-11: the command palette, which leaves reading to quick add.
  let parses = 0;
  page.on('request', (sent) => {
    if (sent.method() === 'POST' && sent.url().endsWith('/quick-add/parses')) {
      parses += 1;
    }
  });
  const palette = page.getByRole('dialog', { name: 'Tìm nhanh' });
  const search = palette.getByRole('combobox', {
    name: 'Tìm màn hình hoặc gõ khoản chi',
  });

  await test.step('the palette offers quick add for an expense, unsent', async () => {
    await page.keyboard.press('Control+k');
    await expect(search).toBeFocused();
    await search.pressSequentially('grab 30k', { delay: 20 });
    await expect(palette.getByRole('option').first()).toContainText('Nhập AI');
    expect(parses).toBe(0);
  });

  await test.step('↵ hands it to S02, which reads it once', async () => {
    await search.press('Enter');
    await expect(palette).toBeHidden();
    // The development build runs each effect twice: still one parse.
    await expect(dialog.getByText('1 khoản đã nhận ra')).toBeVisible();
    await expect(
      dialog.getByRole('textbox', { name: 'Câu cần nhập' }),
    ).toHaveValue('grab 30k');
    expect(parses).toBe(1);
    await dialog.getByRole('button', { name: 'Lưu 1 giao dịch' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toHaveCount(1);
    await expect(row.locator('[data-money]')).toHaveText('−30.000₫');
    expect(await listStored(page)).toMatchObject([
      { amount: '30000', title: 'grab', source: 'quick_add' },
    ]);
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(row).toHaveCount(0);
    expect(await listStored(page)).toEqual([]);
  });

  await test.step('closing S02 saves nothing', async () => {
    await overview.click();
    await page.getByRole('button', { name: 'Tìm kiếm' }).click();
    await search.fill('grab 52k');
    await search.press('Enter');
    await expect(dialog.getByText('1 khoản đã nhận ra')).toBeVisible();
    expect(parses).toBe(2);
    expect(await listStored(page)).toEqual([]);
    await dialog.getByRole('button', { name: 'Đóng' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('G then T opens the transactions', async () => {
    await expect(page).toHaveURL('/');
    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await expect(page).toHaveURL('/transactions');
  });

  // Without a reload from here on, so what the screen held must be read again.
  await test.step('the figures count the parses and the undone saves', async () => {
    await toProviders();
    // Three parses; of the two saved, the first one got a category by hand.
    await expect(figures).toHaveText([
      '3',
      '2 lượt tạo giao dịch thành công',
      '50%',
      '1 trong 2 lượt đã lưu phải sửa hoặc bỏ bớt khoản',
      /giây$/,
      'Dự phòng được dùng 0 lần',
    ]);
  });

  await test.step('a parse made over the screen changes them', async () => {
    await page.keyboard.press('Control+k');
    await search.fill('grab 52k');
    await search.press('Enter');
    await expect(dialog.getByText('1 khoản đã nhận ra')).toBeVisible();
    await dialog.getByRole('button', { name: 'Đóng' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL('/settings/ai-providers');
    await expect(figures.first()).toHaveText('4');
  });

  await test.step('without a result, the sentence stays and can be retried', async () => {
    // The answer of the API when no provider read the sentence (ADR-096).
    await page.route('**/quick-add/parses', (route) =>
      route.fulfill({
        status: 409,
        json: { code: 'AI_NO_RESULT', message: 'No result' },
      }),
    );
    await page.getByRole('button', { name: 'Tìm kiếm' }).click();
    await search.fill('grab 52k');
    await search.press('Enter');
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('AI chưa đọc được câu này.');
    await expect(alert.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await expect(
      dialog.getByRole('textbox', { name: 'Câu cần nhập' }),
    ).toHaveValue('grab 52k');
    await expect(dialog.getByRole('listitem')).toHaveCount(0);
  });
});
