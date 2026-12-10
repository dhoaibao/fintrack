import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test';
import { signUp } from './sign-up.js';

// The admin app of the e2e: another name than the web app on `localhost`, so
// the two keep their cookies apart.
const ADMIN_URL = 'http://127.0.0.1:5274';
// Served only by the test API process, which no web proxy forwards.
const GRANT_URL = 'http://127.0.0.1:3100/__e2e/grant-admin';
const PASSWORD = 'Password123!';
const NOT_ADMIN = 'Tài khoản này không có quyền quản trị.';
const SELF =
  'Bạn không thể thực hiện thao tác này với chính tài khoản của mình.';
const IS_ADMIN =
  'Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này.';

/** A browser of its own, with an address so that sign-in limits do not add up. */
async function openBrowser(browser: Browser, ip: string) {
  const context = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${ip}` },
  });
  return context.newPage();
}

/** Signs up on the web app, which also signs that page in there. */
async function newUser(
  browser: Browser,
  request: APIRequestContext,
  ip: string,
) {
  const page = await openBrowser(browser, ip);
  const email = await signUp(page, request);
  return { page, email };
}

async function signInAs(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

const signInHeading = (page: Page) =>
  page.getByRole('heading', { name: 'Đăng nhập quản trị' });

const row = (page: Page, email: string) =>
  page.getByRole('link').filter({ hasText: email });

const field = (page: Page, label: string) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('dd');

const search = (page: Page) =>
  page.getByRole('searchbox', { name: 'Tìm theo tên hoặc email' });

const chip = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

const action = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

const empty = (page: Page) => page.getByText('Không tìm thấy người dùng nào.');

/** Opens the dialog of an action and confirms it. */
async function confirm(
  page: Page,
  {
    name,
    title,
    text,
    done,
  }: Record<'name' | 'title' | 'text' | 'done', string>,
  fill?: (dialog: ReturnType<Page['getByRole']>) => Promise<void>,
) {
  await action(page, name).click();
  const dialog = page.getByRole('alertdialog', { name: title });
  await expect(dialog).toContainText(text);
  await fill?.(dialog);
  await dialog.getByRole('button', { name, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator('[data-toast-title]').filter({ hasText: done }),
  ).toBeVisible();
}

const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

test('the admin app has its own sign-in and turns away who is not an admin', async ({
  browser,
  request,
}) => {
  const { page, email } = await newUser(browser, request, '221');
  const adminRequests: string[] = [];
  page.on('request', (sent) => {
    if (sent.url().includes('/api/admin/')) adminRequests.push(sent.url());
  });

  await test.step('a session of the web app does not reach it', async () => {
    await page.goto(`${ADMIN_URL}/`);
    await expect(signInHeading(page)).toBeVisible();
    await expect(page).toHaveURL(`${ADMIN_URL}/sign-in`);
    expect(adminRequests).toEqual([]);
  });

  await test.step('a verified account without the role is turned away', async () => {
    await signInAs(page, email);
    await expect(page.getByText(NOT_ADMIN)).toBeVisible();
    await expect(page.getByText(email)).toHaveCount(0);
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(signInHeading(page)).toBeVisible();
  });

  await page.context().close();
});

test('an admin finds a user and runs every action', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const admin = await newUser(browser, request, '222');
  const target = await newUser(browser, request, '223');
  const unverified = `e2e-${randomUUID()}@example.test`;

  await test.step('an account that never verified its address', async () => {
    const page = await openBrowser(browser, '224');
    await page.goto('/sign-up');
    await page.getByLabel('Họ và tên').fill('Người dùng e2e');
    await page.getByLabel('Email').fill(unverified);
    await page.getByLabel('Mật khẩu').fill(PASSWORD);
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(page.getByText('Kiểm tra hộp thư của bạn')).toBeVisible();
    await page.context().close();
  });

  const granted = await request.get(GRANT_URL, {
    params: { email: admin.email },
  });
  expect(granted.status()).toBe(200);

  const page = admin.page;

  await test.step('sign in and see the newest accounts first', async () => {
    await page.goto(`${ADMIN_URL}/`);
    await signInAs(page, admin.email);
    await expect(
      page.getByRole('heading', { name: 'Người dùng' }),
    ).toBeVisible();
    await expect(page.getByRole('listitem').first()).toContainText(unverified);
    await expect(row(page, unverified)).toContainText('Chưa xác thực email');
    await expect(row(page, admin.email)).toContainText('Quản trị viên');
    await expect(row(page, target.email)).toContainText('Đang hoạt động');
  });

  await test.step('each chip narrows the list', async () => {
    await chip(page, 'Quản trị viên').click();
    await expect(row(page, admin.email)).toBeVisible();
    await expect(row(page, target.email)).toHaveCount(0);
    await chip(page, 'Chưa xác thực').click();
    await expect(row(page, unverified)).toBeVisible();
    await expect(row(page, admin.email)).toHaveCount(0);
    await chip(page, 'Đã vô hiệu hóa').click();
    await expect(row(page, unverified)).toHaveCount(0);
    await expect(row(page, target.email)).toHaveCount(0);
    await chip(page, 'Tất cả').click();
    await expect(row(page, target.email)).toBeVisible();
  });

  await test.step('search', async () => {
    await search(page).fill(`khong-co-ai-${randomUUID()}`);
    await expect(empty(page)).toBeVisible();
    await search(page).fill(target.email);
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await row(page, target.email).click();
    await expect(
      page.getByRole('heading', { name: 'Thông tin người dùng' }),
    ).toBeVisible();
    await expect(field(page, 'Email')).toHaveText(target.email);
    await expect(field(page, 'Đăng nhập bằng')).toHaveText('Mật khẩu');
    await expect(field(page, 'Vai trò')).toHaveText('Người dùng');
    await expect(field(page, 'Trạng thái')).toHaveText('Đang hoạt động');
  });

  await test.step('disable, after cancelling once', async () => {
    await action(page, 'Vô hiệu hóa').click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(field(page, 'Trạng thái')).toHaveText('Đang hoạt động');

    await confirm(
      page,
      {
        name: 'Vô hiệu hóa',
        title: 'Vô hiệu hóa tài khoản này?',
        text: 'Người dùng sẽ bị đăng xuất khỏi mọi thiết bị và không thể đăng nhập cho đến khi được kích hoạt lại. Dữ liệu của họ được giữ nguyên.',
        done: 'Đã vô hiệu hóa tài khoản.',
      },
      async (open) => {
        await open
          .getByLabel('Lý do (chỉ quản trị viên thấy)')
          .fill('spam e2e');
      },
    );
    await expect(field(page, 'Trạng thái')).toHaveText('Đã vô hiệu hóa');
    await expect(field(page, 'Lý do vô hiệu hóa')).toHaveText('spam e2e');

    await target.page.reload();
    await expect(target.page).toHaveURL('/sign-in');
  });

  await test.step('enable again', async () => {
    await confirm(page, {
      name: 'Kích hoạt lại',
      title: 'Kích hoạt lại tài khoản này?',
      text: 'Người dùng có thể đăng nhập lại.',
      done: 'Đã kích hoạt lại tài khoản.',
    });
    await expect(field(page, 'Trạng thái')).toHaveText('Đang hoạt động');
    await expect(field(page, 'Lý do vô hiệu hóa')).toHaveCount(0);
  });

  await test.step('sign out every device', async () => {
    await signInAs(target.page, target.email);
    await expect(target.page).toHaveURL('/');

    await confirm(page, {
      name: 'Đăng xuất mọi thiết bị',
      title: 'Đăng xuất mọi thiết bị?',
      text: 'Người dùng sẽ phải đăng nhập lại trên mọi thiết bị.',
      done: 'Đã đăng xuất mọi thiết bị.',
    });
    await target.page.reload();
    await expect(target.page).toHaveURL('/sign-in');
  });

  await test.step('grant and revoke admin', async () => {
    await confirm(page, {
      name: 'Cấp quyền quản trị',
      title: 'Cấp quyền quản trị?',
      text: 'Người này sẽ xem được danh sách người dùng, có thể vô hiệu hóa tài khoản và cấp hoặc thu hồi quyền quản trị.',
      done: 'Đã cấp quyền quản trị.',
    });
    await expect(field(page, 'Vai trò')).toHaveText('Quản trị viên');
    await expect(action(page, 'Vô hiệu hóa')).toBeDisabled();
    await expect(page.getByText(IS_ADMIN)).toBeVisible();

    await confirm(page, {
      name: 'Thu hồi quyền quản trị',
      title: 'Thu hồi quyền quản trị?',
      text: 'Người này sẽ không vào được trang quản trị nữa.',
      done: 'Đã thu hồi quyền quản trị.',
    });
    await expect(field(page, 'Vai trò')).toHaveText('Người dùng');
  });

  await test.step('your own account has every action off', async () => {
    await page.getByRole('link', { name: 'Người dùng' }).click();
    await expect(search(page)).toHaveValue(target.email);
    await search(page).fill(admin.email);
    await row(page, admin.email).click();
    for (const name of [
      'Vô hiệu hóa',
      'Đăng xuất mọi thiết bị',
      'Thu hồi quyền quản trị',
    ]) {
      await expect(action(page, name)).toBeDisabled();
    }
    await expect(page.getByText(SELF)).toHaveCount(3);
  });

  await test.step('the list and the detail fit a 390px screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await overflow(page)).toBe(0);
    await page.getByRole('link', { name: 'Người dùng' }).click();
    await expect(row(page, admin.email)).toBeVisible();
    expect(await overflow(page)).toBe(0);
    const out = await page
      .getByRole('button', { name: 'Đăng xuất' })
      .boundingBox();
    expect(out!.height).toBeGreaterThanOrEqual(44);
  });

  await admin.page.context().close();
  await target.page.context().close();
});
