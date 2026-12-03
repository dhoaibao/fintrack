import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { signUp } from './sign-up.js';

// A forgotten password, from sign-in to the new one, against the real API with
// the email captured (ADR-063).

const EMAILS_URL = 'http://127.0.0.1:3100/__e2e/emails';
const OLD_PASSWORD = 'Password123!';
const NEW_PASSWORD = 'Another456?';

async function emailOf(page: Page): Promise<string> {
  const response = await page.request.get('/api/auth/get-session');
  const session = (await response.json()) as { user: { email: string } };
  return session.user.email;
}

async function waitForResetLink(request: APIRequestContext, email: string) {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const response = await request.get(EMAILS_URL, {
        params: { to: email },
      });
      const emails = (await response.json()) as {
        subject: string;
        text: string;
      }[];
      link = emails
        .find((each) => each.subject === 'Đặt lại mật khẩu FinTrack')
        ?.text.match(
          /http:\/\/localhost:3100\/api\/auth\/reset-password\S+/,
        )?.[0];
      return link !== undefined;
    })
    .toBe(true);
  return link!;
}

test('a forgotten password is reset, and every earlier session ends', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.201' });
  await signUp(page, request);
  const email = await emailOf(page);

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { 'x-forwarded-for': '198.51.100.202' },
  });
  const other = await context.newPage();
  let link = '';

  await test.step('ask for the link from sign-in', async () => {
    await other.goto('/sign-in');
    await other.getByRole('link', { name: 'Quên mật khẩu?' }).click();
    await other.getByLabel('Email').fill(email);
    await other.getByRole('button', { name: 'Gửi liên kết đặt lại' }).click();
    await expect(
      other.getByText(`Nếu ${email} có tài khoản FinTrack`),
    ).toBeVisible();
    await expect(
      other.getByRole('button', { name: /^Gửi lại sau \d+ giây$/ }),
    ).toBeDisabled();
    link = await waitForResetLink(request, email);
  });

  await test.step('set the new password and sign in with it', async () => {
    await other.goto(link);
    await other.getByLabel('Mật khẩu mới').fill(NEW_PASSWORD);
    await other.getByLabel('Nhập lại mật khẩu').fill(NEW_PASSWORD);
    await other.getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
    await expect(other.getByText('Đã đặt mật khẩu mới')).toBeVisible();
    await other.getByRole('link', { name: 'Đăng nhập' }).click();
    await other.getByLabel('Email').fill(email);
    await other.getByLabel('Mật khẩu').fill(NEW_PASSWORD);
    await other.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(other).toHaveURL('/');
  });

  await test.step('the first session and the old password are gone', async () => {
    await page.reload();
    await expect(page).toHaveURL('/sign-in');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').fill(OLD_PASSWORD);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Email hoặc mật khẩu không đúng.',
    );
  });

  await test.step('the link works once', async () => {
    await other.goto(link);
    await expect(
      other.getByRole('heading', { name: 'Không đặt lại được mật khẩu' }),
    ).toBeVisible();
    await expect(
      other.getByRole('link', { name: 'Gửi liên kết mới' }),
    ).toBeVisible();
  });

  await context.close();
});
