import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const MOBILE = { width: 390, height: 844 };

// A phone offers touch, and this page is resized to one; without it a tap is
// a mouse click and the touch path is never exercised.
test.use({ hasTouch: true });

/** The day in the workspace timezone, which is how the budget counts days. */
function localDay(): { today: string; dayOfMonth: number } {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  return { today, dayOfMonth: Number(today.slice(8, 10)) };
}

async function workspaceOf(page: Page) {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { workspaces: { id: string }[] };
  return body.workspaces[0]!.id;
}

async function categoriesOf(page: Page, workspaceId: string) {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/categories`,
  );
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    categories: { id: string; name: string; kind: string }[];
  };
  return new Map(body.categories.map((category) => [category.name, category]));
}

async function walletOf(page: Page, workspaceId: string) {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/wallets`,
  );
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { wallets: { id: string }[] };
  return body.wallets[0]!.id;
}

/** How a device at this width activates a control: a tap, or a click. */
async function activate(
  locator: import('@playwright/test').Locator,
  viewport: { width: number },
) {
  if (viewport.width < 600) await locator.tap();
  else await locator.click();
}

async function spend(
  page: Page,
  workspaceId: string,
  walletId: string,
  categoryId: string,
  amount: string,
  today: string,
) {
  const response = await page.request.post(
    `/api/workspaces/${workspaceId}/transactions`,
    {
      data: {
        kind: 'expense',
        amount,
        walletId,
        categoryId,
        occurredAt: `${today}T10:00:00+07:00`,
      },
    },
  );
  expect(response.status(), await response.text()).toBe(201);
}

/** Opens one of the rows of "Thiết lập kỳ" and gives the layer it opens. */
async function openSetting(
  page: Page,
  name: string,
  viewport: { width: number },
) {
  await activate(
    page
      .getByRole('region', { name: 'Thiết lập kỳ' })
      .getByRole('button', { name }),
    viewport,
  );
  const layer = page.getByRole('dialog', { name });
  await expect(layer).toBeVisible();
  return layer;
}

/** Opens a dropdown of a form and picks one of its options. */
async function choose(
  page: Page,
  form: import('@playwright/test').Locator,
  field: string,
  option: string | RegExp,
  viewport: { width: number },
) {
  await activate(
    form.getByRole('button', { name: new RegExp(`^${field} `) }),
    viewport,
  );
  await activate(
    page.getByRole('option', {
      name: option,
      exact: typeof option === 'string',
    }),
    viewport,
  );
}

/**
 * Closes the ended period that `date`, a day of the previous month, stands in.
 * The calendar of a phone holds the day until it is confirmed.
 */
async function closePeriod(
  page: Page,
  date: string,
  viewport: { width: number },
) {
  const form = await openSetting(page, 'Chốt kỳ đã kết thúc', viewport);
  await activate(
    form.getByRole('button', { name: /^Ngày trong kỳ/ }),
    viewport,
  );
  const [year, month, day] = date.split('-') as [string, string, string];
  await activate(
    page.getByRole('button', { name: `Tháng ${Number(month)}, ${year}` }),
    viewport,
  );
  await activate(
    page.getByRole('button', { name: `${day}/${month}/${year}` }),
    viewport,
  );
  if (viewport.width < 768) {
    await activate(
      page.getByRole('button', { name: `Chọn ${day}/${month}` }),
      viewport,
    );
  }
  await activate(
    form.getByRole('button', { name: 'Chốt kỳ', exact: true }),
    viewport,
  );
  return form;
}

const overflow = (page: Page) =>
  page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );

/** Signs a fresh user in, so the workspace has no plan yet. */
async function freshWorkspace(
  page: Page,
  request: Parameters<typeof signUp>[1],
  ip: string,
) {
  await page.context().clearCookies();
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
  await signUp(page, request);
}

/**
 * S08 on a /budget that has no plan: four methods, an income that is always
 * typed by hand or taken from the salary, the split shown before saving, and
 * S04 after saving — at both widths, with and without a salary.
 */
test('S08 sets the plan up at both widths, with and without a salary', async ({
  page,
  request,
}) => {
  const layouts = [
    {
      viewport: { width: 1440, height: 900 },
      salary: false,
      ip: '198.51.100.51',
    },
    {
      viewport: { width: 1440, height: 900 },
      salary: true,
      ip: '198.51.100.52',
    },
    { viewport: MOBILE, salary: false, ip: '198.51.100.53' },
    { viewport: MOBILE, salary: true, ip: '198.51.100.54' },
  ];

  for (const [index, layout] of layouts.entries()) {
    if (index === 0) {
      await page.setExtraHTTPHeaders({ 'x-forwarded-for': layout.ip });
      await signUp(page, request);
    } else {
      await freshWorkspace(page, request, layout.ip);
    }
    await page.setViewportSize(layout.viewport);

    if (layout.salary) {
      const workspaceId = await workspaceOf(page);
      const categories = await categoriesOf(page, workspaceId);
      const walletId = await walletOf(page, workspaceId);
      const { today } = localDay();
      const response = await page.request.post(
        `/api/workspaces/${workspaceId}/transactions`,
        {
          data: {
            kind: 'income',
            amount: '32000000',
            walletId,
            categoryId: categories.get('Lương')!.id,
            occurredAt: `${today}T09:00:00+07:00`,
          },
        },
      );
      expect(response.status(), await response.text()).toBe(201);
    }

    await page.goto('/budget');

    for (const name of ['6 chiếc lọ', '50/30/20', 'Phong bì', 'Zero-based']) {
      await expect(
        page.getByRole('button', { name: new RegExp(`^${name}`) }),
      ).toBeVisible();
    }

    const income = page.getByLabel('Số tiền');
    if (!layout.salary) {
      // No salary transaction, so the income is typed by hand.
      await expect(
        page.getByText('Chưa có giao dịch lương nào', { exact: false }),
      ).toBeVisible();
      await income.fill('32000000');
    } else {
      // The salary is offered, in the workspace's own day.
      const { today } = localDay();
      await expect(
        page.getByText('Lấy từ lương ghi nhận ngày', { exact: false }),
      ).toBeVisible();
      await expect(
        page.getByText(
          `${Number(today.slice(8, 10))}/${Number(today.slice(5, 7))}`,
          { exact: false },
        ),
      ).toBeVisible();
      await expect(income).toHaveValue('32.000.000');
    }

    await page.getByRole('button', { name: /^6 chiếc lọ/ }).click();

    // The split is shown before anything is saved.
    const part = (name: string) =>
      page.getByRole('main').getByRole('listitem').filter({ hasText: name });
    await expect(part('Thiết yếu')).toContainText('17.600.000');
    await expect(part('Cho đi')).toContainText('1.600.000');
    await expect.poll(() => overflow(page)).toBe(0);

    const start = page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' });
    await expect(start).toBeVisible();
    if (layout.viewport === MOBILE) {
      // A full-width action that sits at the bottom of a phone, as drawn.
      const box = await start.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.width), 'action width').toBeGreaterThan(300);
      expect(
        Math.round(box!.y + box!.height),
        'action bottom edge',
      ).toBeGreaterThan(MOBILE.height - 120);
    }

    await start.click();

    // Saving opens S04: the plan of the open period, with its jars.
    await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();
    await expect(
      page.getByText('Thiết yếu', { exact: false }).first(),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByText('Thiết yếu', { exact: false }).first(),
    ).toBeVisible();
    await expect(start).toHaveCount(0);
  }
});

/**
 * S04 with the three states, a jar that has no pace, and the owner's own flow:
 * an envelope and its "Khác" added from the screen, a category mapped to the
 * envelope, a full cover confirmed, and the method switched.
 */
test('S04 shows each state in words and covers an envelope the owner set up', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.52' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const categories = await categoriesOf(page, workspaceId);
  const walletId = await walletOf(page, workspaceId);
  const { today, dayOfMonth } = localDay();
  // A start day just before today keeps the period young, so a plain spend is
  // ahead of its pace rather than at it.
  // Within the days every month has, and as late as today allows.
  const startDay = Math.min(Math.max(dayOfMonth - 1, 1), 28);

  await page.goto('/budget');
  await page.getByLabel('Số tiền').fill('32000000');
  await page.getByRole('button', { name: /^6 chiếc lọ/ }).click();
  await page.getByLabel('Ngày bắt đầu kỳ').fill(String(startDay));
  await page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' }).click();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();

  // The owner adds an envelope and its "Khác" without leaving S04.
  const desktop = { width: 1280 };
  const addLimit = async (name: string, limit: string, other: boolean) => {
    const form = await openSetting(page, 'Thêm hạn mức', desktop);
    await form.getByLabel('Tên', { exact: true }).fill(name);
    await form.getByLabel('Hạn mức', { exact: true }).fill(limit);
    await choose(page, form, 'Thuộc lọ', 'Thiết yếu', desktop);
    if (other) {
      await form
        .getByRole('checkbox', { name: /Đây là “Khác” của lọ này/ })
        .check();
    }
    await form.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByText(name, { exact: false }).first()).toBeVisible();
  };
  await addLimit('Ăn uống nhỏ', '1000000', false);
  await addLimit('Khác', '500000', true);

  // A category may be mapped to the envelope, not only to the jar itself.
  const mapping = await openSetting(page, 'Ánh xạ danh mục', desktop);
  const map = async (category: string, option: string) => {
    await choose(page, mapping, category, option, desktop);
    await expect(
      mapping.getByRole('button', { name: `${category} ${option}` }),
    ).toBeEnabled();
  };
  await map('Cà phê', '— Ăn uống nhỏ');
  await map('Khác', '— Khác');
  // One category stays unclassified, with spending of its own.
  await map('Mua sắm', 'Chưa phân loại');
  await page.keyboard.press('Escape');
  await expect(mapping).toHaveCount(0);

  for (const [category, amount] of [
    ['Cà phê', '1200000'],
    ['Khác', '100000'],
    ['Học tập', '10000'],
    ['Mua sắm', '1600000'],
  ] as const) {
    await spend(
      page,
      workspaceId,
      walletId,
      categories.get(category)!.id,
      amount,
      today,
    );
  }
  await page.reload();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();

  for (const viewport of [{ width: 1440, height: 900 }, MOBILE]) {
    await page.setViewportSize(viewport);
    await page.goto('/budget');
    await expect(page.getByText('Nhịp là gì?')).toBeVisible();
    await expect.poll(() => overflow(page)).toBe(0);

    // The three states, each also in words rather than a colour alone.
    await expect(
      page.getByText('Trong nhịp').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(/Vượt nhịp [\d.]+ ₫/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(
      page.getByText('Vượt kế hoạch').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('Lọ để dành').filter({ visible: true }).first(),
    ).toBeVisible();
    // The unclassified spending stands on its own line, and counts in the total.
    await expect(page.getByText('Chưa phân loại')).toBeVisible();
    await expect(page.getByText('1,60 tr').first()).toBeVisible();
    await expect(page.getByText('Đã chi', { exact: true })).toBeVisible();

    // The savings jar is a jar to set aside: no pace mark on either layout.
    const savings = page
      .locator('[data-bucket-key="savings"]')
      .filter({ visible: true })
      .first();
    await expect(savings).toBeVisible();
    expect(await savings.getByTestId('pace-tick').count()).toBe(0);

    // The method switcher is reachable and usable from the keyboard alone.
    const switcher = page.getByRole('button', { name: '6 chiếc lọ' });
    await switcher.focus();
    await expect(switcher).toBeFocused();
    expect(await switcher.getAttribute('class')).toContain(
      'focus-visible:shadow-halo-button',
    );
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: '50/30/20' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByText('Nhu cầu', { exact: false }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: '6 chiếc lọ' }).click();

    await expect(
      page.getByRole('button', { name: '6 chiếc lọ' }),
    ).toHaveAttribute('aria-pressed', 'true');

    // Every card of a jar carries the pace mark, and only those do.
    const current = (await (
      await page.request.get(`/api/workspaces/${workspaceId}/budget`)
    ).json()) as {
      buckets: {
        status: string | null;
        parentId: string | null;
        id: string;
        name: string;
      }[];
    };
    // Every bucket with a pace carries the mark, a jar and an envelope alike.
    const withPace = current.buckets.filter(
      (bucket) => bucket.status !== null,
    ).length;
    await expect(
      page.getByTestId('pace-tick').filter({ visible: true }),
    ).toHaveCount(withPace);

    // A limit draft opened before the cover, and left open through it.
    await page
      .getByRole('button', { name: 'Sửa hạn mức' })
      .filter({ visible: true })
      .first()
      .click();

    // Covering the over-plan envelope from Khác is one confirmed action, and a
    // phone confirms it with a tap.
    await activate(page.getByRole('button', { name: 'Bù từ Khác' }), viewport);
    await expect(
      page.getByText('Chỉ hai hạn mức đổi', { exact: false }),
    ).toBeVisible();
    await activate(page.getByRole('button', { name: 'Xác nhận bù' }), viewport);
    await expect(page.getByRole('button', { name: 'Bù từ Khác' })).toHaveCount(
      0,
    );
    await expect(
      page.getByText('1,20 tr / 1,20 tr').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('100.000 ₫ / 300.000 ₫').filter({ visible: true }).first(),
    ).toBeVisible();

    // Saving that older draft is refused, and neither limit moves.
    await page
      .getByRole('button', { name: 'Lưu hạn mức' })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(
      page.getByText('1,20 tr / 1,20 tr').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('100.000 ₫ / 300.000 ₫').filter({ visible: true }).first(),
    ).toBeVisible();

    // Switching the method regroups the same spending.
    await page.getByRole('button', { name: '50/30/20' }).click();
    await expect(
      page.getByText('Nhu cầu', { exact: false }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('Mong muốn', { exact: false }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: '6 chiếc lọ' }).click();

    // The editor opens at the limit the envelope holds now, not the one the
    // row first drew, so saving it again changes nothing.
    const edited = page
      .getByRole('button', { name: 'Sửa hạn mức' })
      .filter({ visible: true })
      .first();
    await edited.click();
    await page
      .getByRole('button', { name: 'Lưu hạn mức' })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.getByText('1,20 tr / 1,20 tr').filter({ visible: true }).first(),
    ).toBeVisible();

    // Put the plan back, so the next layout is offered the same cover.
    const envelope = current.buckets.find(
      (bucket) => bucket.name === 'Ăn uống nhỏ',
    )!;
    const other = current.buckets.find(
      (bucket) => bucket.name === 'Khác' && bucket.parentId !== null,
    )!;
    for (const [bucketId, limit, expectedLimit] of [
      [envelope.id, '1000000', '1200000'],
      [other.id, '500000', '300000'],
    ] as const) {
      const response = await page.request.patch(
        `/api/workspaces/${workspaceId}/budget/buckets/${bucketId}`,
        { data: { limit, expectedLimit } },
      );
      expect(response.ok(), await response.text()).toBe(true);
    }
  }
});

/**
 * Closing a period that has ended answers with that period, so the screen asks
 * for the open one again instead of showing history as the current plan.
 */
test('closing a past period leaves the open plan on screen', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.55' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const categories = await categoriesOf(page, workspaceId);
  const walletId = await walletOf(page, workspaceId);
  const { today } = localDay();
  const firstOfThisMonth = `${today.slice(0, 7)}-01`;
  const previousMonth = new Date(
    Date.parse(`${firstOfThisMonth}T00:00:00Z`) - 86_400_000,
  )
    .toISOString()
    .slice(0, 7);
  const inPast = `${previousMonth}-10`;

  await page.goto('/budget');
  await page.getByLabel('Số tiền').fill('10000000');
  await page.getByRole('button', { name: /^6 chiếc lọ/ }).click();
  await page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' }).click();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();

  // A transaction of the period that is closed: the image keeps it, and the
  // open plan does not become the history when that period is written.
  await spend(
    page,
    workspaceId,
    walletId,
    categories.get('Ăn uống')!.id,
    '250000',
    inPast,
  );

  const desktop = { width: 1280 };
  const form = await closePeriod(page, inPast, desktop);

  // The period before this plan has no plan of its own, so it cannot be closed;
  // the refusal stays in its form, and the open period stays on screen.
  await expect(form.getByRole('alert')).toBeVisible();
  await form.getByRole('button', { name: 'Huỷ' }).click();
  await expect(form).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '6 chiếc lọ' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('· kỳ đã chốt')).toHaveCount(0);
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();
});

/**
 * Moves the day the workspace's budget started, so the previous month is an
 * ended period that belongs to the plan. The e2e API is the only route to the
 * database this test cannot otherwise reach.
 */
async function startBudgetOn(
  request: Parameters<typeof signUp>[1],
  workspaceId: string,
  effectiveFrom: string,
) {
  const response = await request.get(
    'http://127.0.0.1:3100/__e2e/budget-start-day',
    { params: { workspaceId, effectiveFrom } },
  );
  expect(response.ok(), await response.text()).toBe(true);
}

/**
 * Closing an ended period that belongs to the plan succeeds: the screen says
 * so, and the open plan stays on screen as the current period.
 */
test('closing an ended period of the plan keeps the open plan on screen', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.56' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const categories = await categoriesOf(page, workspaceId);
  const walletId = await walletOf(page, workspaceId);
  const { today } = localDay();
  const firstOfThisMonth = `${today.slice(0, 7)}-01`;
  const previousMonth = new Date(
    Date.parse(`${firstOfThisMonth}T00:00:00Z`) - 86_400_000,
  )
    .toISOString()
    .slice(0, 7);
  const inPast = `${previousMonth}-10`;

  await page.goto('/budget');
  await page.getByLabel('Số tiền').fill('10000000');
  await page.getByRole('button', { name: /^6 chiếc lọ/ }).click();
  await page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' }).click();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();

  await spend(
    page,
    workspaceId,
    walletId,
    categories.get('Ăn uống')!.id,
    '250000',
    inPast,
  );
  await startBudgetOn(request, workspaceId, `${previousMonth}-01`);
  await page.reload();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();

  const form = await closePeriod(page, inPast, { width: 1280 });
  await expect(form).toHaveCount(0);

  await expect(
    page.getByText('Đã chốt kỳ. Kế hoạch đang mở vẫn là kỳ hiện tại.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '6 chiếc lọ' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // The refresh reads the open plan again, not the closed period.
  await page.reload();
  await expect(page.getByText('Nhịp là gì?', { exact: false })).toBeVisible();
});

/**
 * The automation block of S04 at both widths (ADR-040): the owner turns both
 * rules on, closes an ended period, moves the leftover it offers, and finds the
 * transfer among the transactions.
 */
test('the owner moves the leftover of a closed period at both widths', async ({
  page,
  request,
}, testInfo) => {
  const layouts = [
    {
      name: 'desktop',
      viewport: { width: 1440, height: 900 },
      ip: '198.51.100.161',
    },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.162' },
  ];

  for (const { name, viewport, ip } of layouts) {
    await freshWorkspace(page, request, ip);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const base = `/api/workspaces/${workspaceId}`;
    const categories = await categoriesOf(page, workspaceId);
    const walletId = await walletOf(page, workspaceId);
    const { today } = localDay();
    const previousMonth = new Date(
      Date.parse(`${today.slice(0, 7)}-01T00:00:00Z`) - 86_400_000,
    )
      .toISOString()
      .slice(0, 7);
    const wallets = await page.request.post(`${base}/wallets`, {
      data: { type: 'bank', name: 'Tiết kiệm', openingBalance: '0' },
    });
    expect(wallets.status(), await wallets.text()).toBe(201);
    const first = (
      (await (await page.request.get(`${base}/wallets`)).json()) as {
        wallets: { id: string; name: string }[];
      }
    ).wallets.find((wallet) => wallet.id === walletId)!;

    const plan = await page.request.post(`${base}/budget`, {
      data: { method: 'jars', income: '10000000', startDay: 1 },
    });
    expect(plan.status(), await plan.text()).toBe(201);
    await spend(
      page,
      workspaceId,
      walletId,
      categories.get('Ăn uống')!.id,
      '4000000',
      `${previousMonth}-10`,
    );
    await startBudgetOn(request, workspaceId, `${previousMonth}-01`);

    await page.goto('/budget');
    const panel = page.getByRole('region', { name: 'Quy tắc tự động' });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole('switch', { name: 'Ngày lương tự chia vào 6 lọ' }),
    ).toHaveAttribute('aria-checked', 'false');
    await expect(panel.getByText(/còn dư/)).toHaveCount(0);

    // The ended period is closed by hand, as the job would after its day of grace.
    await closePeriod(page, `${previousMonth}-10`, viewport);
    await expect(
      page.getByText('Đã chốt kỳ. Kế hoạch đang mở vẫn là kỳ hiện tại.'),
    ).toBeVisible();

    const split = panel.getByRole('switch', {
      name: 'Ngày lương tự chia vào 6 lọ',
    });
    await activate(split, viewport);
    await expect(split).toHaveAttribute('aria-checked', 'true');
    const leftover = panel.getByRole('switch', {
      name: 'Tiền thừa cuối kỳ sang Tiết kiệm',
    });
    await activate(leftover, viewport);
    await expect(leftover).toHaveAttribute('aria-checked', 'true');
    await expect(panel.getByText(/Kỳ .* còn dư 6,00 tr/)).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`${name}-block.png`),
      animations: 'disabled',
      fullPage: true,
    });

    await activate(
      panel.getByRole('button', { name: 'Chuyển tiền dư' }),
      viewport,
    );
    const sheet = page.getByRole('dialog', { name: 'Chuyển tiền dư' });
    await sheet.getByRole('textbox', { name: 'Số tiền' }).fill('2000000');
    // An option shows the wallet's balance after its name.
    await choose(page, sheet, 'Từ ví', new RegExp(`^${first.name}`), viewport);
    await choose(page, sheet, 'Về ví', /^Tiết kiệm/, viewport);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-sheet.png`),
      animations: 'disabled',
    });
    await activate(
      sheet.getByRole('button', { name: 'Chuyển', exact: true }),
      viewport,
    );

    await expect(sheet).toHaveCount(0);
    await expect(panel.getByText(/còn dư/)).toHaveCount(0);
    // It stays gone after a reload: the period was marked as moved.
    await page.reload();
    await expect(
      panel.getByRole('switch', { name: 'Tiền thừa cuối kỳ sang Tiết kiệm' }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(panel.getByText(/còn dư/)).toHaveCount(0);

    await page.goto('/transactions');
    await expect(page.getByText('Chuyển sang Tiết kiệm')).toBeVisible();
    await expect(
      page.locator('xpath=//html'),
      'horizontal overflow',
    ).toBeVisible();
    expect(
      await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      ),
    ).toBe(0);
  }
});
