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

  await test.step('parse a sentence', async () => {
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    const field = dialog.getByRole('textbox', { name: 'Câu cần nhập' });
    await expect(field).toBeFocused();
    await field.fill('cf 35k');
    await field.press('Control+Enter');
    await expect(dialog.getByText('Tách được 1 giao dịch')).toBeVisible();
  });

  await test.step('choose the missing category and save', async () => {
    const save = dialog.getByRole('button', { name: 'Lưu 1 giao dịch' });
    await expect(save).toBeDisabled();
    await dialog
      .getByRole('listitem', { name: 'cf' })
      .getByRole('combobox', { name: 'Danh mục' })
      .selectOption({ label: 'Ăn uống' });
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
});
