import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

async function workspaceOf(page: Page) {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { workspaces: { id: string }[] };
  return body.workspaces[0]!.id;
}

async function walletOf(page: Page, workspaceId: string) {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/wallets`,
  );
  const body = (await response.json()) as { wallets: { id: string }[] };
  return body.wallets[0]!.id;
}

async function createGoal(page: Page, workspaceId: string, data: object) {
  const response = await page.request.post(
    `/api/workspaces/${workspaceId}/goals`,
    { data },
  );
  expect(response.status(), await response.text()).toBe(201);
}

/** `count` months after the current month, as the API writes a month. */
function monthAhead(count: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  const total =
    Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** How a device at this width activates a control: a tap, or a click. */
async function activate(locator: Locator, viewport: { width: number }) {
  if (viewport.width < 600) await locator.tap();
  else await locator.click();
}

async function expectNoSidewaysScroll(page: Page) {
  expect(
    // As text: these tests are typed without the DOM library.
    await page.evaluate(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    ),
    'horizontal overflow',
  ).toBe(0);
}

/** S05 against the real API at both widths: the list, then one goal. */
test('goals show on the list and open at both widths', async ({
  page,
  request,
}) => {
  const layouts = [
    { viewport: DESKTOP, ip: '198.51.100.101' },
    { viewport: MOBILE, ip: '198.51.100.102' },
  ];

  for (const [index, { viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const walletId = await walletOf(page, workspaceId);
    const wallet = (name: string, openingBalance: string) => ({
      newWallet: { name, type: 'bank', openingBalance },
    });

    await page.goto('/goals');
    await expect(page.getByText('Chưa có mục tiêu nào')).toBeVisible();

    await createGoal(page, workspaceId, {
      kind: 'emergency',
      months: 6,
      ...wallet('Quỹ dự phòng', '52000000'),
    });
    await createGoal(page, workspaceId, {
      kind: 'sinking',
      name: 'Tết sắp tới',
      icon: 'gift',
      target: '15000000',
      deadline: monthAhead(2),
      auto: { enabled: true, amount: '1500000', day: 5, walletId },
      ...wallet('Tiết kiệm Tết', '8500000'),
    });
    await page.reload();

    const list = page.getByRole('list', { name: 'Mục tiêu có hạn' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText('Tết sắp tới');
    await expect(list).toContainText('Cần góp thêm');
    // A new workspace has no complete month, so the fund has no months yet.
    await expect(
      page.getByText('Cần ít nhất một tháng chi tiêu trọn vẹn', {
        exact: false,
      }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);

    await activate(list.getByRole('link', { name: 'Tết sắp tới' }), viewport);
    await expect(page).toHaveURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('img', { name: 'Đạt 56%' })).toBeVisible();
    await expect(
      page.getByText('3.250.000 ₫/tháng', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Tiền mặt', { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
    // A phone has a way back; from 768px the way stands over the title.
    await activate(
      viewport === MOBILE
        ? page.getByRole('button', { name: 'Quay lại mục tiêu' })
        : page.getByRole('main').getByRole('link', { name: 'Mục tiêu & quỹ' }),
      viewport,
    );
    await expect(list).toBeVisible();
  }
});

const sampleId = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The figures of the S05 artboards, as the API would send them. */
function artboardView(walletId: string) {
  const auto = (amount: string, enabled = true) => ({
    amount,
    day: 5,
    walletId,
    enabled,
    nextOn: enabled ? '2026-12-05' : null,
  });
  const goal = (
    n: number,
    name: string,
    icon: string,
    saved: string,
    target: string,
    percent: number,
    deadline: string,
    needed: string,
    status: string,
    monthly: string,
    enabled = true,
  ) => ({
    id: sampleId(n),
    kind: 'sinking',
    name,
    icon,
    walletId: sampleId(100 + n),
    saved,
    target,
    deadline,
    months: null,
    percent,
    auto: auto(monthly, enabled),
    neededPerMonth: needed,
    status,
    projectedMonth: enabled ? '2027-03' : null,
    monthsLate: enabled ? (status === 'behind' ? 2 : 0) : null,
    runwayTenths: null,
  });
  const transfer = (
    n: number,
    goalNumber: number,
    kind: string,
    amount: string,
    day: string,
  ) => ({
    transactionId: sampleId(700 + n),
    goalId: sampleId(goalNumber),
    kind,
    amount,
    otherWalletId: walletId,
    occurredAt: `2026-11-${day}T03:00:00.000Z`,
  });
  return {
    emergency: {
      id: sampleId(9),
      kind: 'emergency',
      name: 'Quỹ khẩn cấp',
      icon: null,
      walletId: sampleId(109),
      saved: '52000000',
      target: '87000000',
      deadline: null,
      months: 6,
      percent: 59,
      auto: auto('3200000'),
      neededPerMonth: null,
      status: null,
      projectedMonth: '2027-06',
      monthsLate: null,
      runwayTenths: 36,
    },
    goals: [
      goal(
        1,
        'Tết 2027',
        'gift',
        '8500000',
        '15000000',
        57,
        '2027-01',
        '3250000',
        'behind',
        '1500000',
      ),
      goal(
        2,
        'Laptop mới',
        'book',
        '12000000',
        '35000000',
        34,
        '2027-09',
        '2300000',
        'on_track',
        '2300000',
      ),
      goal(
        3,
        'Du lịch Đà Lạt',
        'plane',
        '4500000',
        '8000000',
        56,
        '2027-03',
        '1200000',
        'on_track',
        '1200000',
        false,
      ),
      goal(
        4,
        'Học thạc sĩ',
        'trending',
        '5500000',
        '60000000',
        9,
        '2029-09',
        '1600000',
        'on_track',
        '1600000',
      ),
    ],
    totals: {
      saved: '82500000',
      count: 5,
      autoMonthly: '6450000',
      autoCount: 4,
    },
    basis: {
      periods: [{ start: '2026-10-01', end: '2026-10-31', spent: '14500000' }],
      average: '14500000',
    },
    recent: [
      transfer(1, 9, 'auto', '3200000', '05'),
      transfer(2, 1, 'auto', '1500000', '05'),
      transfer(3, 2, 'auto', '1150000', '05'),
      transfer(4, 3, 'manual', '600000', '12'),
    ],
  };
}

/** Screenshots of the artboards' figures, for the comparison with S05. */
test('the artboard figures fit both widths', async ({
  page,
  request,
}, testInfo) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.103' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const walletId = await walletOf(page, workspaceId);
  await page.route('**/api/workspaces/*/goals', (route) =>
    route.fulfill({ json: artboardView(walletId) }),
  );

  for (const [name, viewport] of [
    ['desktop', DESKTOP],
    ['mobile', MOBILE],
  ] as const) {
    await page.setViewportSize(viewport);
    for (const [screen, path] of [
      ['list', '/goals'],
      ['detail', `/goals/${sampleId(1)}`],
    ] as const) {
      await page.goto(path);
      await expect(
        page.getByRole('img', { name: 'Đạt 57%' }).first(),
      ).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${screen}.png`),
        animations: 'disabled',
        fullPage: true,
      });
    }
  }
});
