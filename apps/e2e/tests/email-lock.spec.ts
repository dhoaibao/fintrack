import { expect, test } from '@playwright/test';
import { signUp } from './sign-up.js';

// The email lock of notification settings against the real API (ADR-063).

const E2E_API = 'http://127.0.0.1:3100/__e2e';

for (const { name, viewport, ip } of [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, ip: '203' },
  { name: 'phone', viewport: { width: 390, height: 844 }, ip: '204' },
]) {
  test(`an unverified address locks the email switches on a ${name}`, async ({
    page,
    request,
  }) => {
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `198.51.100.${ip}` });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const session = (await (
      await page.request.get('/api/auth/get-session')
    ).json()) as { user: { email: string } };
    const { email } = session.user;
    const unmarked = await request.get(`${E2E_API}/email-unverified`, {
      params: { email },
    });
    expect(unmarked.status()).toBe(200);

    await page.goto('/settings/notifications');
    for (const type of ['Lọ dùng quá 85%', 'Nhắc hạn trả nợ']) {
      const toggle = page.getByRole('switch', { name: `${type}: Email` });
      await expect(toggle).toBeDisabled();
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await expect(
        page.getByRole('switch', { name: `${type}: Trong ứng dụng` }),
      ).toBeEnabled();
    }
    await expect(page.getByText('Cần xác thực email')).toHaveCount(2);

    await page.getByRole('button', { name: 'Gửi lại email xác thực' }).click();
    // The title alone: the toast also says it to a screen reader for a moment.
    await expect(
      page.getByText('Đã gửi lại email xác thực', { exact: true }),
    ).toBeVisible();
    // The mail of sign-up, and the one just asked for.
    await expect
      .poll(async () => {
        const response = await request.get(`${E2E_API}/emails`, {
          params: { to: email },
        });
        return ((await response.json()) as { subject: string }[]).filter(
          (each) => each.subject === 'Xác thực email tài khoản FinTrack',
        ).length;
      })
      .toBe(2);
  });
}
