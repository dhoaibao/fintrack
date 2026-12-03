import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

// Served only by the test API process, which the web proxy does not forward.
const EMAILS_URL = 'http://127.0.0.1:3100/__e2e/emails';
const PANEL_TITLE = 'Gõ như nhắn tin, sổ chi tiêu tự cập nhật.';

/** The verification links mailed to an address, once there are `count`. */
async function verificationLinks(
  request: APIRequestContext,
  email: string,
  count: number,
) {
  let emails: { text: string }[] = [];
  await expect
    .poll(async () => {
      const response = await request.get(EMAILS_URL, {
        params: { to: email },
      });
      emails = (await response.json()) as { text: string }[];
      return emails.length;
    })
    .toBe(count);
  return emails.map(
    ({ text }) =>
      text.match(/http:\/\/localhost:3100\/api\/auth\/verify-email[^\s]*/)![0],
  );
}

const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

async function expectFits(page: Page, wide: boolean) {
  await expect(page.getByText(PANEL_TITLE)).toHaveCount(wide ? 1 : 0);
  expect(await overflow(page)).toBe(0);
}

async function expectTouchHeight(page: Page, name: string) {
  const box = await page.getByRole('button', { name }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

test('sign up, sign in too early, verify, and open a bad link at 1440 and 390px', async ({
  page,
  request,
}) => {
  const layouts = [
    { width: 1440, height: 900, ip: '198.51.100.171' },
    { width: 390, height: 844, ip: '198.51.100.172' },
  ];

  for (const { width, height, ip } of layouts) {
    const wide = width >= 1024;
    const email = `e2e-${randomUUID()}@example.test`;
    await page.context().clearCookies();
    // An address of its own, so the sign-in limits of the layouts do not add up.
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await page.setViewportSize({ width, height });

    await test.step(`sign up at ${width}px`, async () => {
      await page.goto('/sign-up');
      await expectFits(page, wide);
      await page.getByLabel('Họ và tên').fill('Người dùng e2e');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Mật khẩu').fill('Password123!');
      if (!wide) await expectTouchHeight(page, 'Đăng ký');
      await page.getByRole('button', { name: 'Đăng ký' }).click();
      await expect(page.getByText(`Đã gửi tới ${email}`)).toBeVisible();
      await expectFits(page, wide);
      await verificationLinks(request, email, 1);
    });

    await test.step(`sign in before verifying at ${width}px`, async () => {
      await page.getByRole('link', { name: 'Quay lại đăng nhập' }).click();
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Mật khẩu').fill('Password123!');
      await page.getByRole('button', { name: 'Đăng nhập' }).click();
      const callout = page.getByRole('alert');
      await expect(callout).toContainText('Email chưa được xác thực');
      // The alert reads the message alone; the way to resend stands under it.
      await expect(callout.getByRole('button')).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Gửi lại email xác thực' })
        .click();
      await expect(
        page.getByText('Đã gửi lại email xác thực', { exact: true }),
      ).toBeVisible();
      await expectFits(page, wide);
    });

    const links = await verificationLinks(request, email, 2);

    await test.step(`follow the link at ${width}px`, async () => {
      await page.goto(links.at(-1)!);
      await expect(page).toHaveURL('/');
    });

    await test.step(`open a bad link at ${width}px`, async () => {
      await page.context().clearCookies();
      await page.goto(links[0]!.replace(/token=[^&]+/, 'token=bad'));
      await expect(
        page.getByRole('heading', { name: 'Xác thực chưa hoàn tất' }),
      ).toBeVisible();
      await expect(page.getByRole('alert')).toContainText(
        'Nhập email để nhận liên kết mới.',
      );
      await expect(page.getByLabel('Email nhận liên kết mới')).toBeVisible();
      if (!wide) await expectTouchHeight(page, 'Gửi lại email xác thực');
      await expectFits(page, wide);
    });
  }
});
