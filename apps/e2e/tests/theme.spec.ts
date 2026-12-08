import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';
import { storeTheme } from './theme.js';

// The theme of a device (ADR-059): the script of index.html before the first
// paint, the choice in the shell, and every route of the shell in Dark.

// Blocked, it leaves the page as it stands before the app runs.
const APP_SCRIPT = '**/src/main.tsx*';
// --bg of Dark in packages/ui/src/theme.css.
const DARK_GROUND = 'rgb(11, 12, 26)';

// The detail pages show what they show for a record that is not there.
const ROUTES = [
  { path: '/', subPage: false },
  { path: '/transactions', subPage: false },
  { path: '/transactions/recurring', subPage: false },
  { path: '/budget', subPage: false },
  { path: '/goals', subPage: false },
  { path: `/goals/${randomUUID()}`, subPage: true },
  { path: '/debts', subPage: false },
  { path: `/debts/${randomUUID()}`, subPage: true },
  { path: '/settings', subPage: true },
  { path: '/account', subPage: false },
  { path: '/settings/ai-providers', subPage: true },
  { path: '/settings/notifications', subPage: true },
];

const html = (page: Page) => page.locator('html');

const FIRST_PAINT = [
  { kept: null, device: 'dark', theme: 'light' },
  { kept: 'dark', device: 'light', theme: 'dark' },
  { kept: 'system', device: 'dark', theme: 'dark' },
  { kept: 'system', device: 'light', theme: 'light' },
] as const;

for (const { kept, device, theme } of FIRST_PAINT) {
  test(`before the app runs, ${kept ?? 'no choice'} on a ${device} device is ${theme}`, async ({
    page,
  }) => {
    await page.route(APP_SCRIPT, (route) => route.abort());
    await page.emulateMedia({ colorScheme: device });
    if (kept) await storeTheme(page, kept);

    await page.goto('/sign-in');

    await expect(html(page)).toHaveAttribute('data-theme', theme);
    await expect(page.locator('#root')).toBeEmpty();
  });
}

/** The policy that the deployment spec puts on the pages (5.4). */
function deploymentPolicy() {
  const spec = readFileSync(
    new URL('../../../docs/specs/phase-2-first-deployment.md', import.meta.url),
    'utf8',
  );
  const policy = /`Content-Security-Policy: ([^`]+)`/.exec(spec)?.[1];
  expect(policy, 'the policy of section 5.4').toContain(
    "script-src 'self' 'sha256-",
  );
  return policy!;
}

test('the deployment policy runs the theme script, and only by its hash', async ({
  page,
}) => {
  const policy = deploymentPolicy();
  let served = policy;
  await page.route(APP_SCRIPT, (route) => route.abort());
  await page.route('**/sign-in', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': served },
    });
  });
  await storeTheme(page, 'dark');
  const open = async () => {
    const response = await page.goto('/sign-in');
    expect(response?.headers()['content-security-policy']).toBe(served);
  };

  await open();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');

  served = policy.replace(
    /'sha256-[^']+'/,
    `'sha256-${Buffer.alloc(32).toString('base64')}'`,
  );
  await open();
  await expect(html(page)).not.toHaveAttribute('data-theme');
});

test('a choice on "Cài đặt" or in the account menu holds over a reload', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.181' });
  await signUp(page, request);
  const isTheme = (theme: string) =>
    expect(html(page)).toHaveAttribute('data-theme', theme);
  // The page "Cài đặt" holds the choice, not the sidebar (ADR-084).
  const settings = page
    .getByRole('main')
    .getByRole('radiogroup', { name: 'Giao diện' });
  const menu = page.getByRole('dialog', { name: 'Tài khoản' });
  const openMenu = () =>
    page.getByRole('button', { name: 'Tài khoản' }).click();

  await test.step('the page "Cài đặt"', async () => {
    await isTheme('light');
    await page
      .getByRole('navigation', { name: 'Điều hướng', exact: true })
      .getByRole('link', { name: 'Cài đặt' })
      .click();
    await expect(page).toHaveURL('/settings');
    await expect(settings.getByRole('radio', { name: 'Sáng' })).toBeChecked();
    await settings.getByRole('radio', { name: 'Tối' }).click();
    await isTheme('dark');
    await page.reload();
    await expect(settings.getByRole('radio', { name: 'Tối' })).toBeChecked();
    await isTheme('dark');
  });

  await test.step('the account menu, which follows the system', async () => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openMenu();
    await menu.getByRole('radio', { name: 'Hệ thống' }).click();
    await isTheme('dark');
    await page.reload();
    await isTheme('dark');
    await openMenu();
    await expect(menu.getByRole('radio', { name: 'Hệ thống' })).toBeChecked();
    await page.emulateMedia({ colorScheme: 'light' });
    await isTheme('light');
    await menu.getByRole('radio', { name: 'Tối' }).click();
    await page.reload();
    await isTheme('dark');
  });
});

test('every route of the shell draws in Dark at 1440 and 390px', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.182' });
  await storeTheme(page, 'dark');
  await signUp(page, request);

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const phone = width < 768;
    for (const { path, subPage } of ROUTES) {
      await test.step(`${path} at ${width}px`, async () => {
        await page.goto(path);
        await expect(page.getByRole('main')).toBeVisible();
        await expect(page).toHaveURL(path);
        if (phone) {
          await expect(
            page.getByRole('navigation', { name: 'Điều hướng dưới' }),
          ).toHaveCount(subPage ? 0 : 1);
        } else {
          await expect(
            page.getByRole('navigation', { name: 'Điều hướng', exact: true }),
          ).toBeVisible();
        }
        await expect(html(page)).toHaveAttribute('data-theme', 'dark');
        await expect(html(page)).toHaveCSS('background-color', DARK_GROUND);
        await expect
          .poll(() =>
            page.evaluate<number>(
              'document.documentElement.scrollWidth - document.documentElement.clientWidth',
            ),
          )
          .toBe(0);
      });
    }
  }
});
