import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

// Served only by the test API process, which the web proxy does not forward.
const EMAILS_URL = 'http://127.0.0.1:3000/__e2e/emails';

interface CapturedEmail {
  subject: string;
  text: string;
}

async function waitForVerificationLink(
  request: APIRequestContext,
  email: string,
) {
  let emails: CapturedEmail[] = [];
  await expect
    .poll(async () => {
      const response = await request.get(EMAILS_URL, {
        params: { to: email },
      });
      emails = (await response.json()) as CapturedEmail[];
      return emails.length;
    })
    .toBe(1);

  expect(emails[0]!.subject).toBe('Xác thực email tài khoản FinTrack');
  const link = emails[0]!.text.match(
    /http:\/\/localhost:3000\/api\/auth\/verify-email[^\s]*/,
  )?.[0];
  expect(link, 'verification link in the email text').toBeDefined();
  return link!;
}

/**
 * The stored transaction as the signed-in user's API returns it. The screen is
 * not enough: it hides a deleted row from its own cache, and shows the category
 * name when a title is missing.
 */
async function fetchStored(page: Page, transactionId: string) {
  const workspaces = await page.request.get('/api/workspaces');
  const body = (await workspaces.json()) as { workspaces: { id: string }[] };
  expect(body.workspaces).toHaveLength(1);
  return page.request.get(
    `/api/workspaces/${body.workspaces[0]!.id}/transactions/${transactionId}`,
  );
}

// AC-4 of docs/specs/phase-1-foundation.md.
test('sign up, verify, add, delete, and undo keeps the transaction intact', async ({
  page,
  request,
}) => {
  const email = `e2e-${randomUUID()}@example.test`;

  // Playwright takes any answer on the port as "ready", also from a program that
  // took it while the e2e API was starting. Only the e2e API has this route, and
  // it listens only after it holds the loopback ports, so ask before the browser
  // sends anything.
  await test.step('port 3000 is served by the e2e API', async () => {
    const response = await request.get(EMAILS_URL, { params: { to: email } });
    expect(response.status(), 'another program answers on port 3000').toBe(200);
    expect(await response.json()).toEqual([]);
  });

  await test.step('sign up', async () => {
    await page.goto('/sign-up');
    await page.getByLabel('Họ và tên').fill('Người dùng e2e');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').fill('Password123!');
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(page.getByText('Kiểm tra hộp thư của bạn')).toBeVisible();
  });

  await test.step('verify the email', async () => {
    await page.goto(await waitForVerificationLink(request, email));
    await expect(page).toHaveURL('/');
  });

  // A row is the only button that holds the title as its own text. The category
  // differs from the title, so a lost title cannot hide behind the category name.
  const row = page
    .getByRole('button')
    .filter({ has: page.getByText('Cà phê', { exact: true }) });

  await test.step('add the transaction', async () => {
    await page
      .getByRole('navigation', { name: 'Điều hướng' })
      .getByRole('link', { name: 'Giao dịch' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Chưa có giao dịch nào' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Thêm giao dịch' }).first().click();

    const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
    await expect(form.getByRole('radio', { name: 'Chi' })).toBeChecked();
    await form.getByLabel('Số tiền').fill('35000');
    await form.getByLabel('Tên giao dịch').fill('Cà phê');
    await form.getByLabel('Danh mục').selectOption({ label: 'Ăn uống' });
    await form.getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(form).toBeHidden();

    await expect(row).toHaveCount(1);
    await expect(row.getByText('Cà phê', { exact: true })).toHaveCount(1);
    await expect(row.getByText('Ăn uống', { exact: true })).toBeVisible();
    await expect(row.getByText('Tiền mặt', { exact: true })).toBeVisible();
    // A true minus sign, with ₫ in its own span.
    await expect(row.locator('[data-money]')).toHaveText('−35.000₫');
    await expect(row.locator('[data-money] > span')).toHaveText('₫');
  });

  // Includes the time, so "intact" covers every column the list shows.
  const rowBeforeDelete = await row.innerText();
  let transactionId = '';
  let storedBeforeDelete: unknown;

  await test.step('delete it', async () => {
    await row.click();
    await expect(page).toHaveURL(/[?&]tx=/);
    transactionId = new URL(page.url()).searchParams.get('tx') ?? '';
    expect(transactionId).not.toBe('');

    const stored = await fetchStored(page, transactionId);
    expect(stored.status()).toBe(200);
    storedBeforeDelete = await stored.json();
    expect(storedBeforeDelete).toMatchObject({
      id: transactionId,
      kind: 'expense',
      amount: '35000',
      title: 'Cà phê',
    });

    await page
      .getByRole('region', { name: 'Chi tiết giao dịch' })
      .getByRole('button', { name: 'Xóa giao dịch' })
      .click();
    await expect(row).toHaveCount(0);
  });

  await test.step('undo within the 8-second toast', async () => {
    // The toast appears once the server has answered the delete.
    const undo = page.getByRole('button', { name: 'Hoàn tác' });
    await expect(undo).toBeVisible();
    const deleted = await fetchStored(page, transactionId);
    expect(deleted.status(), 'the delete was stored').toBe(404);
    await undo.click();
    await expect(
      page.getByText('Đã khôi phục giao dịch').first(),
    ).toBeVisible();
  });

  await test.step('the server still has the same transaction', async () => {
    // Same id, title, category, wallet, amount, and time: restored, not
    // created again.
    const restored = await fetchStored(page, transactionId);
    expect(restored.status()).toBe(200);
    expect(await restored.json()).toEqual(storedBeforeDelete);

    await page.reload();
    await expect(row).toHaveCount(1);
    await expect(row).toHaveText(rowBeforeDelete, { useInnerText: true });
    await row.click();
    await expect(page).toHaveURL(new RegExp(`[?&]tx=${transactionId}(&|$)`));
  });
});
