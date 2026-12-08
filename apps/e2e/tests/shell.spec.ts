import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// AC-3 of docs/specs/ui-redesign.md: every route sits in the shell at the three
// widths, and the controls of the shell act (ADR-047). From 768px each marks
// the one entry of the navigation spec (ADR-084).
const ROUTES = [
  { path: '/', subPage: false, entry: 'Tổng quan' },
  { path: '/transactions', subPage: false, entry: 'Giao dịch' },
  // A tab of Giao dịch with the bar; its phone header has no search (ADR-084).
  {
    path: '/transactions/recurring',
    subPage: false,
    entry: 'Giao dịch',
    search: false,
  },
  // The wallets have no search in their header.
  { path: '/wallets', subPage: true, entry: 'Ví', search: false },
  { path: '/budget', subPage: false, entry: 'Ngân sách' },
  { path: '/goals', subPage: false, entry: 'Mục tiêu' },
  { path: '/debts', subPage: false, entry: 'Nợ' },
  { path: '/settings', subPage: true, entry: 'Cài đặt' },
  { path: '/settings/ai-providers', subPage: true, entry: 'Cài đặt' },
  { path: '/settings/notifications', subPage: true, entry: 'Cài đặt' },
  // The phone tab of the account; from 768px no entry leads to it.
  { path: '/account', subPage: false, entry: null, search: false },
];

/** The one tab of the phone bar each screen with the bar marks (ADR-084). */
const TABS: Record<string, string> = {
  '/': 'Tổng quan',
  '/transactions': 'Giao dịch',
  '/transactions/recurring': 'Giao dịch',
  '/budget': 'Kế hoạch',
  '/goals': 'Kế hoạch',
  '/debts': 'Kế hoạch',
  '/account': 'Tài khoản',
};

const sideNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Điều hướng', exact: true });
const bottomNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Điều hướng dưới' });

// The tests have no DOM types, so the page gets its code as text.
const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

async function closeWithEscape(page: Page, name: string) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name })).toBeHidden();
}

/** Search and the bell of a place: the side from 768px, a phone header below. */
async function useSearchAndBell(page: Page, place: Locator) {
  await place.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(page.getByRole('dialog', { name: 'Tìm nhanh' })).toBeVisible();
  await closeWithEscape(page, 'Tìm nhanh');
  await place.getByRole('button', { name: /^Thông báo/ }).click();
  await expect(page.getByRole('dialog', { name: 'Thông báo' })).toBeVisible();
  await closeWithEscape(page, 'Thông báo');
}

/** The form that an add button opened, closed again. */
async function expectForm(page: Page) {
  const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
  await expect(form).toBeVisible();
  await closeWithEscape(page, 'Thêm giao dịch');
}

test('every route sits in the shell at 1440, 1024, and 390px', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.88' });
  await signUp(page, request);

  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const phone = width < 768;
    for (const { path, subPage, entry, search = true } of ROUTES) {
      await test.step(`${path} at ${width}px`, async () => {
        await page.goto(path);
        await expect(page.getByRole('main')).toBeVisible();
        const headed = !(phone && subPage);

        if (phone) {
          await expect(sideNav(page)).toHaveCount(0);
          await expect(bottomNav(page)).toHaveCount(subPage ? 0 : 1);
          if (!subPage) {
            const tab = bottomNav(page).locator('[aria-current="page"]');
            await expect(tab).toHaveCount(1);
            await expect(tab).toHaveAccessibleName(TABS[path]!);
          }
        } else {
          await expect(sideNav(page)).toBeVisible();
          await expect(bottomNav(page)).toBeHidden();
          const marked = sideNav(page).locator('[aria-current="page"]');
          await expect(marked).toHaveCount(entry ? 1 : 0);
          if (entry) await expect(marked).toHaveAccessibleName(entry);
        }

        // From 768px search and the bell are the side's on every screen, and
        // no screen header holds them (ADR-084). On a phone each screen draws
        // its own header (ADR-048 to ADR-055), and only the overview holds
        // the account.
        const overview = path === '/';
        if (!phone) {
          await useSearchAndBell(page, page.locator('aside'));
          const header = page.getByRole('main').locator('header');
          await expect(
            header.getByRole('button', { name: /^Thông báo/ }),
          ).toHaveCount(0);
          await expect(
            header.getByRole('button', { name: /^Tìm kiếm/ }),
          ).toHaveCount(0);
        } else if (headed && search) {
          await useSearchAndBell(page, page.getByRole('main'));
        }
        await expect(
          page.getByRole('button', { name: 'Tài khoản' }),
        ).toHaveCount(headed && (!phone || overview) ? 1 : 0);
        await expect.poll(() => overflow(page)).toBe(0);
      });
    }
  }

  await test.step('Kế hoạch returns to the last plan screen on a phone', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/goals');
    const plan = page
      .getByRole('main')
      .getByRole('navigation', { name: 'Kế hoạch' });
    await expect(plan.locator('[aria-current="page"]')).toHaveText('Mục tiêu');
    await bottomNav(page).getByRole('link', { name: 'Tổng quan' }).click();
    await expect(page).toHaveURL('/');
    await bottomNav(page).getByRole('link', { name: 'Kế hoạch' }).click();
    await expect(page).toHaveURL('/goals');
    await plan.getByRole('link', { name: 'Nợ' }).click();
    await expect(page).toHaveURL('/debts');
    await expect(plan.locator('[aria-current="page"]')).toHaveText('Nợ');
  });

  await test.step('the sidebar folds and stays folded', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Thu gọn thanh bên' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Mở rộng thanh bên' }).click();
    await expect(page.getByText('Không gian', { exact: true })).toBeVisible();
  });

  await test.step('the account menu stays inside a low window', async () => {
    await page.getByRole('button', { name: 'Tài khoản' }).click();
    // With the theme row it is a popover of buttons (ADR-059).
    const menu = page.getByRole('dialog', { name: 'Tài khoản' });
    await expect(menu).toBeInViewport({ ratio: 1 });
    await closeWithEscape(page, 'Tài khoản');
    await expect(menu).toBeHidden();
  });

  await test.step('add acts at each width', async () => {
    await page.goto('/transactions');
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Thêm giao dịch' })
      .first()
      .click();
    await expectForm(page);

    // Between the phone and the old wide screens, a screen with its own header
    // keeps the button.
    await page.setViewportSize({ width: 900, height: 900 });
    // The phone step below stays on the last screen, which keeps its bar.
    for (const path of [
      '/debts',
      '/goals',
      '/settings',
      '/settings/ai-providers',
      '/settings/notifications',
      '/budget',
    ]) {
      await page.goto(path);
      await page.getByRole('button', { name: 'Thêm giao dịch' }).click();
      await expectForm(page);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await bottomNav(page)
      .getByRole('button', { name: 'Thêm giao dịch' })
      .click();
    await expectForm(page);
  });
});
