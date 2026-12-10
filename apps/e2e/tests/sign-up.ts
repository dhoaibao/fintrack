import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

// Served only by the test API process, which the web proxy does not forward.
const EMAILS_URL = 'http://127.0.0.1:3100/__e2e/emails';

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
    /http:\/\/localhost:3100\/api\/auth\/verify-email[^\s]*/,
  )?.[0];
  expect(link, 'verification link in the email text').toBeDefined();
  return link!;
}

/**
 * Signs up a new user and verifies the email, which signs the page in. Returns
 * the address.
 */
export async function signUp(page: Page, request: APIRequestContext) {
  const email = `e2e-${randomUUID()}@example.test`;

  // Playwright takes any answer on the port as "ready", also from a program that
  // took it while the e2e API was starting. Only the e2e API has this route, and
  // it listens only after it holds the loopback ports, so ask before the browser
  // sends anything.
  await test.step('port 3100 is served by the e2e API', async () => {
    const response = await request.get(EMAILS_URL, { params: { to: email } });
    expect(response.status(), 'another program answers on port 3100').toBe(200);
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

  return email;
}
