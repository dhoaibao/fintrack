import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// AC-13 of docs/specs/ui-redesign-backend.md: a user creates workspaces and
// switches between them, and no screen shows data of the former one (ADR-082).

interface Summary {
  id: string;
  name: string;
}

async function workspaces(page: Page): Promise<Summary[]> {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { workspaces: Summary[] }).workspaces;
}

async function firstOf<T>(page: Page, path: string, key: string): Promise<T> {
  const response = await page.request.get(path);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as Record<string, T[]>)[key]![0]!;
}

/** An expense of today in the workspace, through the API. */
async function spend(page: Page, workspaceId: string, title: string) {
  const base = `/api/workspaces/${workspaceId}`;
  const wallet = await firstOf<{ id: string }>(
    page,
    `${base}/wallets`,
    'wallets',
  );
  const response = await page.request.get(`${base}/categories`);
  const { categories } = (await response.json()) as {
    categories: { id: string; kind: string }[];
  };
  const category = categories.find((each) => each.kind === 'expense')!;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  const created = await page.request.post(`${base}/transactions`, {
    data: {
      kind: 'expense',
      amount: '45000',
      walletId: wallet.id,
      categoryId: category.id,
      occurredAt: `${today}T08:00:00+07:00`,
      title,
    },
  });
  expect(created.status(), await created.text()).toBe(201);
}

async function addWallet(page: Page, workspaceId: string, name: string) {
  const response = await page.request.post(
    `/api/workspaces/${workspaceId}/wallets`,
    { data: { type: 'bank', name, openingBalance: '0' } },
  );
  expect(response.status(), await response.text()).toBe(201);
}

const box = (page: Page) => page.getByRole('button', { name: /^Không gian: / });

async function switchFromBox(page: Page, name: string) {
  await box(page).click();
  await page
    .getByRole('menu', { name: 'Chọn không gian' })
    .getByRole('menuitem', { name, exact: true })
    .click();
  await expect(box(page)).toContainText(name);
}

/** What each screen shows of one workspace, and none of the other. */
async function expectOnly(page: Page, own: string[], other: string[]) {
  for (const path of ['/', '/transactions', '/wallets']) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('main')).toBeVisible();
      if (path !== '/wallets') {
        await expect(page.getByText(own[0]!).first()).toBeVisible();
        await expect(page.getByText(other[0]!)).toHaveCount(0);
      } else {
        await expect(page.getByText(own[1]!).first()).toBeVisible();
        await expect(page.getByText(other[1]!)).toHaveCount(0);
      }
    });
  }
}

test('a user creates a workspace and switches at 1440 and 390px', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '203.0.113.1' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, request);
  const [personal] = await workspaces(page);
  await spend(page, personal!.id, 'Cà phê riêng');
  await addWallet(page, personal!.id, 'Ví riêng');

  await test.step('create Gia đình from the workspace box', async () => {
    await page.goto('/transactions');
    await expect(box(page)).toContainText('Cá nhân');
    await box(page).click();
    await page
      .getByRole('menu', { name: 'Chọn không gian' })
      .getByRole('menuitem', { name: 'Tạo không gian mới' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Tạo không gian mới' });
    await dialog.getByLabel('Tên không gian').fill('Gia đình');
    await dialog.getByRole('button', { name: 'Tạo không gian' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText('Đã tạo và chuyển sang Gia đình', { exact: true }),
    ).toBeVisible();
    await expect(box(page)).toContainText('Gia đình');
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(page.getByText('Cà phê riêng')).toHaveCount(0);
  });

  const family = (await workspaces(page)).find(
    (each) => each.name === 'Gia đình',
  )!;
  await spend(page, family.id, 'Sữa cho bé');
  await addWallet(page, family.id, 'Quỹ chung');

  await test.step('Gia đình shows only its own data', async () => {
    await expectOnly(
      page,
      ['Sữa cho bé', 'Quỹ chung'],
      ['Cà phê riêng', 'Ví riêng'],
    );
  });

  await test.step('switch to Cá nhân and back, on the same path', async () => {
    await page.goto('/transactions');
    await switchFromBox(page, 'Cá nhân');
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(page.getByText('Cà phê riêng')).toBeVisible();
    await expect(page.getByText('Sữa cho bé')).toHaveCount(0);
    await expectOnly(
      page,
      ['Cà phê riêng', 'Ví riêng'],
      ['Sữa cho bé', 'Quỹ chung'],
    );

    await page.goto('/transactions');
    await switchFromBox(page, 'Gia đình');
    await expect(page.getByText('Sữa cho bé')).toBeVisible();
    await expect(page.getByText('Cà phê riêng')).toHaveCount(0);
  });

  await test.step('a reload keeps the choice', async () => {
    await page.reload();
    await expect(box(page)).toContainText('Gia đình');
    await expect(page.getByText('Sữa cho bé')).toBeVisible();
  });

  await test.step('at 390px, switch from the account menu', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Tài khoản' }).click();
    // With the theme row it is a sheet of buttons (ADR-059).
    const sheet = page.getByRole('dialog', { name: 'Tài khoản' });
    await sheet.getByRole('button', { name: 'Cá nhân', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText('Cà phê riêng').first()).toBeVisible();
    await expect(page.getByText('Sữa cho bé')).toHaveCount(0);

    await page.getByRole('button', { name: 'Tài khoản' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Tài khoản' })
        .getByRole('button', { name: 'Cá nhân (đang dùng)' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
  });

  await test.step('at 390px, switch from the page "Tài khoản"', async () => {
    await page
      .getByRole('navigation', { name: 'Điều hướng dưới' })
      .getByRole('link', { name: 'Tài khoản' })
      .click();
    await expect(page).toHaveURL('/account');
    const spaces = page.getByRole('region', { name: 'Không gian' });
    await spaces.getByRole('button', { name: 'Gia đình', exact: true }).click();
    await expect(
      spaces.getByRole('button', { name: 'Gia đình (đang dùng)' }),
    ).toBeVisible();
    await expect(page).toHaveURL('/account');
  });
});
