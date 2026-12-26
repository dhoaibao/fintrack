import { randomUUID } from 'node:crypto';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

// The English journey of the product (ADR-090, ADR-091).

const EMAILS_URL = 'http://127.0.0.1:3100/__e2e/emails';
const GRANT_URL = 'http://127.0.0.1:3100/__e2e/grant-admin';
const ADMIN_URL = 'http://127.0.0.1:5274';
const PASSWORD = 'Password123!';
const DAY = 86_400_000;

const ROUTES = [
  '/',
  '/transactions',
  '/transactions/recurring',
  '/wallets',
  '/budget',
  '/goals',
  `/goals/${randomUUID()}`,
  '/debts',
  `/debts/${randomUUID()}`,
  '/settings',
  '/account',
  '/settings/ai-providers',
  '/settings/notifications',
];

const html = (page: Page) => page.locator('html');

const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

const fits = (page: Page) => expect.poll(() => overflow(page)).toBe(0);

/** `YYYY-MM-DD` on the workspace's clock. */
const localDay = (at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(at);

/** Picks English on the sign-up screen, signs up, and follows the link. */
async function signUpInEnglish(page: Page, request: APIRequestContext) {
  const email = `e2e-${randomUUID()}@example.test`;
  await page.goto('/sign-up');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(
    page.getByRole('heading', { name: 'Create an account' }),
  ).toBeVisible();
  await page.getByLabel('Full name').fill('English e2e');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByText('Check your inbox')).toBeVisible();

  let emails: { subject: string; text: string }[] = [];
  await expect
    .poll(async () => {
      const response = await request.get(EMAILS_URL, {
        params: { to: email },
      });
      emails = (await response.json()) as typeof emails;
      return emails.length;
    })
    .toBe(1);
  expect(emails[0]!.subject).toBe('Verify the email of your FinTrack account');
  const link = emails[0]!.text.match(
    /http:\/\/localhost:3100\/api\/auth\/verify-email[^\s]*/,
  )?.[0];
  await page.goto(link!);
  await expect(page).toHaveURL('/');
  await expect(html(page)).toHaveAttribute('lang', 'en');
  return email;
}

async function read<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(path);
  expect(response.ok(), path).toBe(true);
  return (await response.json()) as T;
}

async function create(page: Page, path: string, data: object) {
  const response = await page.request.post(path, { data });
  expect(response.status(), await response.text()).toBe(201);
}

/** The personal workspace and its default names. */
async function workspaceOf(page: Page) {
  const { workspaces } = await read<{
    workspaces: { id: string; name: string }[];
  }>(page, '/api/workspaces');
  const workspace = workspaces[0]!;
  const base = `/api/workspaces/${workspace.id}`;
  const { wallets } = await read<{ wallets: { id: string; name: string }[] }>(
    page,
    `${base}/wallets`,
  );
  const { categories } = await read<{
    categories: { id: string; name: string }[];
  }>(page, `${base}/categories`);
  return { workspace, base, wallets, categories };
}

test('an English visitor signs up, adds a sentence, and switches language', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.231' });
  await signUpInEnglish(page, request);
  const navigation = page.getByRole('navigation', {
    name: 'Navigation',
    exact: true,
  });

  await test.step('the first screens and the default names', async () => {
    await expect(
      navigation.getByRole('link', { name: 'Overview' }),
    ).toBeVisible();
    const { workspace, wallets, categories } = await workspaceOf(page);
    expect(workspace.name).toBe('Personal');
    expect(wallets.map((each) => each.name)).toEqual(['Cash']);
    expect(categories.map((each) => each.name)).toContain('Food and drink');
    await navigation.getByRole('link', { name: 'Budget' }).click();
    await expect(page.getByText('Essentials').first()).toBeVisible();
  });

  await test.step('quick add reads an English sentence', async () => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Try: cf 35k momo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Quick add with AI' });
    await dialog
      .getByRole('textbox', { name: 'Sentence to add' })
      .fill('lunch 2.5m yesterday');
    await dialog.getByRole('button', { name: 'Read', exact: true }).click();
    const item = dialog.getByRole('listitem', { name: 'lunch' });
    await expect(item).toContainText('2.500.000');
    await expect(item).toContainText('Yesterday');
    await item.getByRole('button', { name: /^Category/ }).click();
    await page.getByRole('option', { name: 'Food and drink' }).click();
    await dialog.getByRole('button', { name: /^Save 1 transaction/ }).click();
    await expect(dialog).toHaveCount(0);

    const { base } = await workspaceOf(page);
    const yesterday = localDay(new Date(Date.now() - DAY));
    const { days } = await read<{
      days: { date: string; transactions: { amount: string }[] }[];
    }>(page, `${base}/transactions?from=${yesterday}&to=${yesterday}`);
    const saved = days.find((each) => each.date === yesterday);
    expect(saved?.transactions.map((each) => each.amount)).toEqual(['2500000']);
  });

  await test.step('Settings changes the language and keeps it', async () => {
    const heading = (name: string) =>
      page.getByRole('heading', { level: 1, name });
    const words = {
      en: {
        navigation: 'Navigation',
        overview: 'Overview',
        transactions: 'Transactions',
        settings: 'Settings',
        food: 'Food and drink',
      },
      vi: {
        navigation: 'Điều hướng',
        overview: 'Tổng quan',
        transactions: 'Giao dịch',
        settings: 'Cài đặt',
        food: 'Ăn uống',
      },
    } as const;
    type Language = keyof typeof words;
    // A row of its own, dated now. The sentence of the step above is of
    // yesterday, which both screens leave out on the first of a month, and
    // its save keeps the transactions screen on that month for a few seconds.
    const { base, wallets, categories } = await workspaceOf(page);
    await create(page, `${base}/transactions`, {
      kind: 'expense',
      amount: '45000',
      walletId: wallets[0]!.id,
      categoryId: categories.find((each) => each.name === 'Food and drink')!.id,
      occurredAt: new Date().toISOString(),
      title: 'tea break',
    });
    // One full load, so that the list of categories is fetched in English.
    // Every move after it is a link of the sidebar, never `goto`: that list
    // stays in the cache for minutes, so only the refetch that follows the
    // switch can change a name on the screen (ADR-097).
    await page.goto('/');
    const go = (
      language: Language,
      entry: 'overview' | 'transactions' | 'settings',
    ) =>
      page
        .getByRole('navigation', {
          name: words[language].navigation,
          exact: true,
        })
        .getByRole('link', { name: words[language][entry] })
        .click();
    // The category of that row on one of the two screens that list it.
    const seeFood = async (
      language: Language,
      screen: 'overview' | 'transactions',
    ) => {
      await go(language, screen);
      const row = page
        .getByRole('main')
        .getByRole(screen === 'overview' ? 'link' : 'button')
        .filter({ hasText: 'tea break' })
        .first();
      await expect(row).toContainText(words[language].food);
      await expect(row).not.toContainText(
        words[language === 'en' ? 'vi' : 'en'].food,
      );
    };

    await seeFood('en', 'overview');
    await seeFood('en', 'transactions');
    await go('en', 'settings');
    await expect(heading('Settings')).toBeVisible();
    await page.getByRole('radio', { name: 'Tiếng Việt' }).click();
    await expect(heading('Cài đặt')).toBeVisible();
    await expect(html(page)).toHaveAttribute('lang', 'vi');
    await seeFood('vi', 'overview');
    await seeFood('vi', 'transactions');

    // The choice stays after a reload, and so does the name.
    await page.reload();
    await expect(html(page)).toHaveAttribute('lang', 'vi');
    await seeFood('vi', 'overview');
    await go('vi', 'settings');
    await expect(heading('Cài đặt')).toBeVisible();
    await page.getByRole('radio', { name: 'English' }).click();
    await expect(heading('Settings')).toBeVisible();
    await seeFood('en', 'overview');
    await seeFood('en', 'transactions');
  });
});

test('every route in English fits 1440 and 390px', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.232' });
  await signUpInEnglish(page, request);

  // Something on the budget, the goals, and the debts screens.
  const { base, wallets, categories } = await workspaceOf(page);
  await create(page, `${base}/budget`, { method: 'jars' });
  await create(page, `${base}/transactions`, {
    kind: 'income',
    amount: '20000000',
    walletId: wallets[0]!.id,
    categoryId: categories.find((each) => each.name === 'Salary')!.id,
    occurredAt: new Date().toISOString(),
    title: 'December salary with the yearly bonus',
  });
  const food = categories.find((each) => each.name === 'Food and drink')!;
  await create(page, `${base}/transactions`, {
    kind: 'expense',
    amount: '12500000',
    walletId: wallets[0]!.id,
    categoryId: food.id,
    occurredAt: new Date().toISOString(),
    title: 'A long dinner with the whole family',
  });
  await create(page, `${base}/goals`, {
    kind: 'sinking',
    name: 'New Year',
    icon: 'gift',
    target: '150000000',
    deadline: localDay(new Date(Date.now() + 70 * DAY)).slice(0, 7),
    newWallet: { name: 'Savings', type: 'bank', openingBalance: '8500000' },
  });
  await create(page, `${base}/debts`, {
    kind: 'installment',
    name: 'Motorbike loan',
    icon: 'vehicle',
    aprBps: 1200,
    owed: '17800000',
    principal: '30000000',
    lender: 'FE',
    minPayment: '1650000',
    dueDay: 5,
  });

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ROUTES) {
      await test.step(`${path} at ${width}px`, async () => {
        await page.goto(path);
        await expect(page.getByRole('main')).toBeVisible();
        await expect(page).toHaveURL(path);
        await expect(html(page)).toHaveAttribute('lang', 'en');
        await page.waitForLoadState('networkidle');
        await fits(page);
      });
    }
  }

  // The budget of a month, and of the one before it, at both widths.
  for (const width of [1440, 390]) {
    await test.step(`the budget in English at ${width}px`, async () => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/budget');
      await expect(page.getByRole('region', { name: /income$/ })).toBeVisible();
      await expect(
        page.getByRole('region', { name: 'Assign categories' }),
      ).toBeVisible();
      await expect(page.getByText('What is pace?')).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`budget-${width}.png`),
        animations: 'disabled',
        fullPage: true,
      });
      await page
        .getByRole('group', { name: 'Choose month' })
        .getByRole('button', { name: 'Previous month' })
        .click();
      await expect(page.getByText('Past month')).toBeVisible();
      await fits(page);
    });
  }

  // The page can fit while a line inside it is cut: these two show whole.
  await test.step('the overview lines at 390px', async () => {
    await page.goto('/');
    for (const text of [
      /^Food and drink · .+ · \d{2}:\d{2}$/,
      /^Food and drink is the largest · 100%$/,
    ]) {
      const line = page.getByText(text);
      await expect(line).toBeVisible();
      const cut = await line.evaluate((element) => [
        element.scrollWidth - element.clientWidth,
        element.scrollHeight - element.clientHeight,
      ]);
      expect(Math.max(...cut)).toBeLessThanOrEqual(0);
    }
  });
});

test('the admin app takes a choice signed out, then follows the account', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.233' });
  const email = await signUpInEnglish(page, request);
  const granted = await request.get(GRANT_URL, { params: { email } });
  expect(granted.status()).toBe(200);

  const context = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': '198.51.100.234' },
    viewport: { width: 390, height: 844 },
  });
  const admin = await context.newPage();

  await test.step('the sign-in screen in either language', async () => {
    await admin.goto(`${ADMIN_URL}/sign-in`);
    await admin.getByRole('radio', { name: 'English' }).click();
    await expect(
      admin.getByRole('heading', { name: 'Admin sign in' }),
    ).toBeVisible();
    await fits(admin);
    await admin.getByRole('radio', { name: 'Tiếng Việt' }).click();
    await expect(
      admin.getByRole('heading', { name: 'Đăng nhập quản trị' }),
    ).toBeVisible();
  });

  await test.step('the English account is shown in English', async () => {
    await admin.getByLabel('Email').fill(email);
    await admin.getByLabel('Mật khẩu').fill(PASSWORD);
    await admin.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(admin.getByRole('heading', { name: 'Users' })).toBeVisible();
    await expect(html(admin)).toHaveAttribute('lang', 'en');
    await fits(admin);
    await admin.getByRole('link').filter({ hasText: email }).click();
    await expect(
      admin.getByRole('heading', { name: 'User details' }),
    ).toBeVisible();
    await expect(
      admin.getByText('You cannot do this to your own account.'),
    ).toHaveCount(3);
    await fits(admin);
  });

  await context.close();
});
