import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

/** The workspace id and the month expense that its overview reports. */
async function readOverview(page: Page) {
  const workspaces = await page.request.get('/api/workspaces');
  const body = (await workspaces.json()) as { workspaces: { id: string }[] };
  const workspaceId = body.workspaces[0]!.id;
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/overview`,
  );
  const overview = (await response.json()) as { monthExpense: string };
  return { workspaceId, monthExpense: overview.monthExpense };
}

async function listStored(page: Page) {
  const { workspaceId } = await readOverview(page);
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/transactions`,
  );
  const list = (await response.json()) as {
    days: { transactions: Record<string, unknown>[] }[];
  };
  return list.days.flatMap((day) => day.transactions);
}

// AC-8 of the pending-items run: docs/decisions/ADR-031-pending-items.md.
test('quick add saves what is ready, and the rest is confirmed or discarded in S03', async ({
  page,
  request,
}) => {
  // The API limits sign-ups for one address, and the other tests use theirs.
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.88' });
  await signUp(page, request);
  const dialog = page.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
  const pending = page.getByRole('region', { name: /Cần xác nhận/ });
  const row = page
    .getByRole('button')
    .filter({ has: page.getByText('AI', { exact: true }) });

  async function parse(text: string) {
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    const field = dialog.getByRole('textbox', { name: 'Câu cần nhập' });
    await expect(field).toBeFocused();
    await field.fill(text);
    await field.press('Control+Enter');
    await expect(dialog.getByText('2 khoản đã nhận ra')).toBeVisible();
  }

  await test.step('parse two items and save the one that is ready', async () => {
    await parse('cf 35k, lẩu 420k chia 4');
    await dialog
      .getByRole('listitem', { name: 'cf' })
      .getByRole('button', { name: /^Danh mục/ })
      .click();
    await page.getByRole('option', { name: 'Ăn uống', exact: true }).click();
    await expect(
      dialog.getByRole('button', { name: 'Lưu 2 giao dịch' }),
    ).toBeDisabled();
    await dialog.getByRole('button', { name: 'Lưu 1 khoản đã chắc' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Đã lưu 1 giao dịch').first()).toBeVisible();
    await expect(
      page.getByText('1 khoản chờ ở mục Cần xác nhận.', { exact: true }),
    ).toBeVisible();
  });

  await test.step('the waiting item is listed and counts in no total', async () => {
    await expect(page).toHaveURL('/transactions');
    await expect(pending).toBeVisible();
    await expect(pending.getByText('1 khoản', { exact: true })).toBeVisible();
    await expect(pending.getByRole('listitem', { name: 'lẩu' })).toBeVisible();
    await expect(row).toHaveCount(1);
    expect(await listStored(page)).toMatchObject([
      { amount: '35000', title: 'cf', source: 'quick_add' },
    ]);
    expect((await readOverview(page)).monthExpense).toBe('35000');
  });

  await test.step('confirm it with the share, and it becomes an AI row', async () => {
    const hotpot = pending.getByRole('listitem', { name: 'lẩu' });
    await hotpot.getByRole('button', { name: /^Danh mục/ }).click();
    await page.getByRole('option', { name: 'Ăn uống', exact: true }).click();
    await hotpot.getByRole('button', { name: 'Phần tôi 105.000 ₫' }).click();
    await hotpot.getByRole('button', { name: 'Lưu giao dịch' }).click();

    await expect(pending).toBeHidden();
    await expect(row).toHaveCount(2);
    expect(await listStored(page)).toHaveLength(2);
    expect((await readOverview(page)).monthExpense).toBe('140000');
  });

  await test.step('a second waiting item can be discarded', async () => {
    // One item gets its category and is saved, so only the other one waits.
    await page
      .getByRole('navigation', { name: 'Điều hướng', exact: true })
      .getByRole('link', { name: 'Tổng quan' })
      .click();
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    const field = dialog.getByRole('textbox', { name: 'Câu cần nhập' });
    await field.fill('cf 30k, trà 5k');
    await field.press('Control+Enter');
    await expect(dialog.getByText('2 khoản đã nhận ra')).toBeVisible();
    await dialog
      .getByRole('listitem', { name: 'cf' })
      .getByRole('button', { name: /^Danh mục/ })
      .click();
    await page.getByRole('option', { name: 'Ăn uống', exact: true }).click();
    await dialog.getByRole('button', { name: 'Lưu 1 khoản đã chắc' }).click();
    await expect(dialog).toBeHidden();
    await expect(pending.getByRole('listitem', { name: 'trà' })).toBeVisible();
    expect((await readOverview(page)).monthExpense).toBe('170000');

    await pending.getByRole('button', { name: 'Bỏ khoản này' }).click();

    await expect(
      page.getByText('Đã bỏ 1 khoản chờ', { exact: true }),
    ).toBeVisible();
    await expect(pending).toBeHidden();
    expect(await listStored(page)).toHaveLength(3);
    expect((await readOverview(page)).monthExpense).toBe('170000');
  });
});
