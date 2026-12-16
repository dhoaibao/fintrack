import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

// The archive of a wallet and its way back, against the real API (ADR-066).

const clock = (ahead = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    Date.now() + ahead * 86_400_000,
  );

const rows = (page: Page, list: 'Đang dùng' | 'Đã lưu trữ') =>
  page.getByRole('list', { name: list }).getByRole('listitem');

const confirmation = (page: Page) => page.getByRole('alertdialog');

const archivedToggle = (page: Page) =>
  page.getByRole('button', { name: 'Đã lưu trữ', exact: true });

/** Writes what the test starts from, through the API of the signed-in page. */
async function setUp(page: Page) {
  const listed = await page.request.get('/api/workspaces');
  const { workspaces } = (await listed.json()) as {
    workspaces: { id: string }[];
  };
  const base = `/api/workspaces/${workspaces[0]!.id}`;
  const post = async <T>(path: string, data: object) => {
    const response = await page.request.post(`${base}/${path}`, { data });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json()) as T;
  };
  const wallet = (name: string, openingBalance = '0') =>
    post<{ id: string }>('wallets', {
      type: 'ewallet',
      name,
      openingBalance,
    });
  const categories = await page.request.get(`${base}/categories`);
  const expense = (
    (await categories.json()) as {
      categories: { id: string; kind: string }[];
    }
  ).categories.find((category) => category.kind === 'expense')!.id;
  return { post, wallet, expense };
}

async function openAddPicker(page: Page) {
  await page.goto('/');
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Thêm giao dịch' })
    .first()
    .click();
  const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
  await form.getByRole('button', { name: /^Ví/ }).click();
  await expect(page.getByRole('option', { name: 'Thêm ví' })).toBeVisible();
  return page.getByRole('option');
}

test('a wallet is archived with what uses it, and restored', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.213' });
  await signUp(page, request);
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step('set up a wallet that a rule and a goal use', async () => {
    const api = await setUp(page);
    const zalo = await api.wallet('ZaloPay');
    await api.wallet('Techcombank', '5000000');
    // From tomorrow, so that no job moves money before the archive.
    await api.post('recurring-rules', {
      kind: 'expense',
      amount: '260000',
      walletId: zalo.id,
      categoryId: api.expense,
      title: 'Netflix',
      rrule: 'FREQ=DAILY',
      startsOn: clock(1),
    });
    await api.post('goals', {
      kind: 'sinking',
      name: 'Tết',
      icon: 'gift',
      target: '15000000',
      deadline: clock(400).slice(0, 7),
      newWallet: { name: 'Sổ Tết', type: 'bank', openingBalance: '0' },
      // A day that is not today.
      auto: {
        enabled: true,
        amount: '100000',
        day: (Number(clock().slice(8)) % 28) + 1,
        walletId: zalo.id,
      },
    });
  });

  await test.step('a wallet with a balance is refused, and says why', async () => {
    await page.goto('/wallets');
    await page
      .getByRole('button', { name: 'Thao tác khác với ví Techcombank' })
      .click();
    await page.getByRole('menuitem', { name: 'Lưu trữ ví' }).click();
    await expect(confirmation(page)).toContainText('Số dư của ví đang khác 0');
    await confirmation(page).getByRole('button', { name: 'Đóng' }).click();
    await expect(confirmation(page)).toBeHidden();
  });

  await test.step('the dialog counts what the archive stops', async () => {
    await page
      .getByRole('button', { name: 'Thao tác khác với ví ZaloPay' })
      .click();
    await page.getByRole('menuitem', { name: 'Lưu trữ ví' }).click();
    await expect(confirmation(page)).toContainText('1 lịch định kỳ');
    await expect(confirmation(page)).toContainText('1 mục tiêu');
    await confirmation(page)
      .getByRole('button', { name: 'Lưu trữ ví' })
      .click();
    await expect(confirmation(page)).toBeHidden();
    const month = `${clock().slice(5, 7)}/${clock().slice(0, 4)}`;
    await expect(archivedToggle(page)).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await archivedToggle(page).click();
    await expect(rows(page, 'Đã lưu trữ')).toContainText([
      `ZaloPayLưu trữ ${month}`,
    ]);
    await expect(rows(page, 'Đang dùng')).toHaveCount(3);
    await expect(
      page.getByText('3 ví đang dùng · 1 ví đã lưu trữ'),
    ).toBeVisible();
  });

  await test.step('no picker or card offers it, and its rule waits', async () => {
    const options = await openAddPicker(page);
    await expect(options.filter({ hasText: 'Techcombank' })).toHaveCount(1);
    await expect(options.filter({ hasText: 'ZaloPay' })).toHaveCount(0);
    await page.goto('/');
    const cards = page
      .getByRole('list', { name: 'Ví', exact: true })
      .getByRole('listitem');
    await expect(cards).toHaveCount(3);
    await expect(cards.filter({ hasText: 'ZaloPay' })).toHaveCount(0);
    await page.goto('/transactions/recurring');
    await expect(
      page.getByText('Ví không còn dùng được. Đổi ví rồi tiếp tục.'),
    ).toBeVisible();
  });

  await test.step('restore brings it back and turns nothing on', async () => {
    await page.goto('/wallets');
    await archivedToggle(page).click();
    await page.getByRole('button', { name: 'Khôi phục ví ZaloPay' }).click();
    await expect(page.getByRole('list', { name: 'Đã lưu trữ' })).toBeHidden();
    // In its old place, before the wallets made after it.
    await expect(rows(page, 'Đang dùng')).toContainText([
      'Tiền mặt',
      'ZaloPay',
      'Techcombank',
      'Sổ Tết',
    ]);
    const options = await openAddPicker(page);
    await expect(options.filter({ hasText: 'ZaloPay' })).toHaveCount(1);
    await page.goto('/transactions/recurring');
    await expect(
      page.getByText('Ví không còn dùng được. Đổi ví rồi tiếp tục.'),
    ).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('a wallet is archived from its form, and restored', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.214' });
    await signUp(page, request);
    await (await setUp(page)).wallet('ZaloPay');

    await page.goto('/wallets');
    await page.getByRole('button', { name: 'Sửa ví ZaloPay' }).tap();
    await page
      .getByRole('dialog', { name: 'Sửa ví' })
      .getByRole('button', { name: 'Lưu trữ ví' })
      .tap();
    await expect(confirmation(page)).toContainText('Lưu trữ ví “ZaloPay”?');
    await confirmation(page).getByRole('button', { name: 'Lưu trữ ví' }).tap();
    await expect(confirmation(page)).toBeHidden();
    await archivedToggle(page).tap();
    await expect(rows(page, 'Đã lưu trữ')).toHaveCount(1);
    await expect(rows(page, 'Đang dùng')).toHaveCount(1);

    await page.getByRole('button', { name: 'Khôi phục ví ZaloPay' }).tap();
    await expect(rows(page, 'Đang dùng')).toHaveCount(2);
    await expect(
      page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      ),
    ).resolves.toBe(0);
  });
});
