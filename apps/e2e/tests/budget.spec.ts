import { expect, test, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const MOBILE = { width: 390, height: 844 };

// A phone offers touch, and this page is resized to one; without it a tap is
// a mouse click and the touch path is never exercised.
test.use({ hasTouch: true });

/** The day in the workspace timezone, which is how the budget counts days. */
function localDay(): { today: string; lastDay: boolean } {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000);
  return { today, lastDay: tomorrow.getUTCDate() === 1 };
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

async function record(
  page: Page,
  workspaceId: string,
  data: {
    kind: 'income' | 'expense';
    amount: string;
    walletId: string;
    categoryId: string;
    day: string;
    title?: string;
  },
) {
  const { day, ...entry } = data;
  const response = await page.request.post(
    `/api/workspaces/${workspaceId}/transactions`,
    { data: { ...entry, occurredAt: `${day}T10:00:00+07:00` } },
  );
  expect(response.status(), await response.text()).toBe(201);
}

/** The month before that of `day`, as `YYYY-MM`. */
const monthBefore = (day: string) =>
  new Date(Date.parse(`${day.slice(0, 7)}-01T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 7);

/** "Thu nhập tháng 11", as the card of the month of `month` is named. */
const incomeCard = (page: Page, month: string) =>
  page.getByRole('region', {
    name: `Thu nhập tháng ${Number(month.slice(5, 7))}`,
    exact: true,
  });

/** What a phone touches is at least 44px high. */
async function expectTouchable(
  targets: import('@playwright/test').Locator,
  what: string,
) {
  const count = await targets.count();
  expect(count, what).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const box = await targets.nth(index).boundingBox();
    expect(Math.round(box!.height), `${what} ${index}`).toBeGreaterThanOrEqual(
      44,
    );
  }
}

/** Opens one of the rows of "Cài đặt ngân sách" and gives the layer it opens. */
async function openSetting(
  page: Page,
  name: string,
  viewport: { width: number },
) {
  await activate(
    page
      .getByRole('region', { name: 'Cài đặt ngân sách' })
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
 * S08 on a /budget that has no plan: the income of the month to tick, the four
 * methods, and the split, all on one screen, and S04 after saving. At both
 * widths, with and without an income.
 */
test('S08 sets the plan up at both widths, with and without an income', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(150_000);
  const wide = { width: 1440, height: 900 };
  const layouts = [
    { name: 'desktop', viewport: wide, income: false, ip: '198.51.100.51' },
    { name: 'desktop', viewport: wide, income: true, ip: '198.51.100.52' },
    { name: 'mobile', viewport: MOBILE, income: false, ip: '198.51.100.53' },
    { name: 'mobile', viewport: MOBILE, income: true, ip: '198.51.100.54' },
  ];
  const { today } = localDay();

  for (const { name, viewport, income, ip } of layouts) {
    await freshWorkspace(page, request, ip);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    if (income) {
      const categories = await categoriesOf(page, workspaceId);
      const walletId = await walletOf(page, workspaceId);
      const categoryId = categories.get('Lương')!.id;
      for (const [title, amount] of [
        ['Lương e2e', '32000000'],
        ['Hoàn tiền e2e', '2000000'],
      ] as const) {
        await record(page, workspaceId, {
          kind: 'income',
          amount,
          walletId,
          categoryId,
          day: today,
          title,
        });
      }
    }

    await page.goto('/budget');
    for (const method of ['6 chiếc lọ', '50/30/20', 'Phong bì', 'Zero-based']) {
      await expect(
        page.getByRole('button', { name: new RegExp(`^${method}`) }),
      ).toBeVisible();
    }
    const card = incomeCard(page, today);
    const part = (jar: string) =>
      page.getByRole('main').getByRole('listitem').filter({ hasText: jar });
    if (income) {
      // The refund is not split, and the shares follow at once.
      await expect(part('Thiết yếu')).toContainText('18.700.000');
      await activate(
        card.getByRole('checkbox', { name: /Hoàn tiền e2e/ }),
        viewport,
      );
      await expect(part('Thiết yếu')).toContainText('17.600.000');
      await expect(part('Cho đi')).toContainText('1.600.000');
    } else {
      await expect(card).toContainText('Chưa có khoản thu nào');
      await expect(
        card.getByRole('button', { name: 'Thêm giao dịch' }),
      ).toBeVisible();
    }
    await expect.poll(() => overflow(page)).toBe(0);
    await page.screenshot({
      path: testInfo.outputPath(
        `${name}-setup-${income ? 'income' : 'empty'}.png`,
      ),
      animations: 'disabled',
      fullPage: true,
    });

    const start = page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' });
    if (viewport === MOBILE) {
      // A full-width action that sits at the bottom of a phone, as drawn.
      const box = await start.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.width), 'action width').toBeGreaterThan(300);
      expect(
        Math.round(box!.y + box!.height),
        'action bottom edge',
      ).toBeGreaterThan(MOBILE.height - 120);
      if (income) await expectTouchable(card.locator('label'), 'income row');
    }
    await activate(start, viewport);

    // Saving opens S04: the plan of this month, with its jars.
    await expect(page.getByText('Nhịp là gì?')).toBeVisible();
    await expect(page.locator('[data-bucket-key]')).toHaveCount(6);
    await expect(page.locator('[data-bucket-key="essentials"]')).toContainText(
      income ? '17.600.000' : 'Chưa có hạn mức',
    );
    await page.reload();
    await expect(page.locator('[data-bucket-key]')).toHaveCount(6);
    await expect(start).toHaveCount(0);
    // The tick of the setup is still off.
    if (income) {
      await expect(
        card.getByRole('checkbox', { name: /Hoàn tiền e2e/ }),
      ).not.toBeChecked();
    }
  }
});

/**
 * S04 with the three states, a jar that has no pace, and the owner's own flow:
 * an envelope and its "Khác" added from the screen, a category assigned to the
 * envelope, a full cover confirmed, and the method switched.
 */
test('S04 shows each state in words and covers an envelope the owner set up', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.55' });
  await signUp(page, request);
  const workspaceId = await workspaceOf(page);
  const categories = await categoriesOf(page, workspaceId);
  const walletId = await walletOf(page, workspaceId);
  const { today, lastDay } = localDay();
  await record(page, workspaceId, {
    kind: 'income',
    amount: '32000000',
    walletId,
    categoryId: categories.get('Lương')!.id,
    day: today,
  });

  await page.goto('/budget');
  await page.getByRole('button', { name: 'Bắt đầu với 6 chiếc lọ' }).click();
  await expect(page.getByText('Nhịp là gì?')).toBeVisible();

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

  // A category may be assigned to the envelope, not only to the jar itself.
  const assign = page.getByRole('region', { name: 'Xếp danh mục' });
  const map = async (category: string, option: string) => {
    await choose(page, assign, category, option, desktop);
    await expect(
      assign.getByRole('button', { name: `${category} ${option}` }),
    ).toBeVisible();
  };
  await map('Cà phê', '— Ăn uống nhỏ');
  await map('Khác', '— Khác');
  // One category stays unassigned, with spending of its own.
  await map('Mua sắm', 'Chưa xếp');
  await expect(
    assign.getByRole('group', { name: 'Chưa xếp' }).getByText('Mua sắm'),
  ).toBeVisible();

  for (const [category, amount] of [
    ['Cà phê', '1200000'],
    ['Khác', '100000'],
    ['Học tập', '10000'],
    // The whole limit of its jar, so ahead of any day but the last.
    ['Giải trí', '3200000'],
    ['Mua sắm', '1600000'],
  ] as const) {
    await record(page, workspaceId, {
      kind: 'expense',
      amount,
      walletId,
      categoryId: categories.get(category)!.id,
      day: today,
    });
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
    if (!lastDay) {
      await expect(
        page
          .getByText(/Vượt nhịp [\d.]+ ₫/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    }
    await expect(
      page.getByText('Vượt kế hoạch').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('Lọ để dành').filter({ visible: true }).first(),
    ).toBeVisible();
    // Unassigned spending is said under the summary, which leads to its card.
    await activate(
      page.getByRole('button', { name: '1 danh mục chưa xếp đã chi 1,60 tr' }),
      viewport,
    );
    await expect(
      assign.getByRole('heading', { name: 'Xếp danh mục' }),
    ).toBeFocused();
    await expect(assign).toBeInViewport();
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
 * The two cards of ADR-105 at both widths: what is ticked and assigned here
 * changes the figures at once, and stays after a reload.
 */
test('the income and the categories change the plan at both widths', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const layouts = [
    {
      name: 'desktop',
      viewport: { width: 1440, height: 900 },
      ip: '198.51.100.161',
    },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.162' },
  ];
  const { today } = localDay();

  for (const { name, viewport, ip } of layouts) {
    await freshWorkspace(page, request, ip);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const categories = await categoriesOf(page, workspaceId);
    const walletId = await walletOf(page, workspaceId);
    const of = (category: string) => categories.get(category)!.id;
    const entry = (
      kind: 'income' | 'expense',
      amount: string,
      category: string,
      title: string,
    ) =>
      record(page, workspaceId, {
        kind,
        amount,
        walletId,
        categoryId: of(category),
        day: today,
        title,
      });
    await entry('income', '30000000', 'Lương', 'Lương e2e');
    await entry('income', '2000000', 'Thu nhập khác', 'Hoàn tiền vé máy bay');
    await entry('expense', '4000000', 'Ăn uống', 'Đi chợ');
    await entry('expense', '1600000', 'Mua sắm', 'Áo khoác');
    const plan = await page.request.post(
      `/api/workspaces/${workspaceId}/budget`,
      { data: { method: 'jars' } },
    );
    expect(plan.status(), await plan.text()).toBe(201);
    const cleared = await page.request.put(
      `/api/workspaces/${workspaceId}/budget/mapping/${of('Mua sắm')}`,
      { data: { bucketId: null } },
    );
    expect(cleared.status(), await cleared.text()).toBe(200);

    await page.goto('/budget');
    const jar = (key: string) => page.locator(`[data-bucket-key="${key}"]`);
    const income = incomeCard(page, today);
    const assign = page.getByRole('region', { name: 'Xếp danh mục' });
    await expect(jar('essentials')).toContainText('17.600.000');
    await expect(assign.getByRole('group', { name: 'Chưa xếp' })).toContainText(
      '1,60 tr',
    );
    await expect.poll(() => overflow(page)).toBe(0);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-plan.png`),
      animations: 'disabled',
      fullPage: true,
    });
    if (viewport === MOBILE) {
      await expectTouchable(income.locator('label'), 'income row');
      await expectTouchable(assign.getByRole('button'), 'category field');
      await expectTouchable(
        page
          .getByRole('region', { name: 'Cài đặt ngân sách' })
          .locator('li > *'),
        'setting',
      );
    }

    await activate(
      income.getByRole('checkbox', { name: /Hoàn tiền vé máy bay/ }),
      viewport,
    );
    await expect(jar('essentials')).toContainText('16.500.000');
    await choose(page, assign, 'Mua sắm', 'Hưởng thụ', viewport);
    await expect(jar('enjoyment')).toContainText('1.600.000');
    await expect(
      page.getByRole('button', { name: /danh mục chưa xếp đã chi/ }),
    ).toHaveCount(0);
    // The field moved out of the unassigned, and keeps the focus.
    await expect(
      assign.getByRole('button', { name: 'Mua sắm Hưởng thụ' }),
    ).toBeFocused();

    await page.reload();
    await expect(jar('essentials')).toContainText('16.500.000');
    await expect(jar('enjoyment')).toContainText('1.600.000');
    await expect.poll(() => overflow(page)).toBe(0);
  }
});

/**
 * An earlier month from the picker at both widths: its own figures, without
 * pace or plan editing, and the current month as it was after coming back.
 */
test('an earlier month opens from the picker, and the current one comes back', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const layouts = [
    {
      name: 'desktop',
      viewport: { width: 1440, height: 900 },
      ip: '198.51.100.163',
    },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.164' },
  ];
  const { today } = localDay();
  const past = monthBefore(today);
  const pastName = `tháng ${Number(past.slice(5))}`;

  for (const { name, viewport, ip } of layouts) {
    await freshWorkspace(page, request, ip);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const categories = await categoriesOf(page, workspaceId);
    const walletId = await walletOf(page, workspaceId);
    for (const [kind, amount, category, day] of [
      ['income', '30000000', 'Lương', `${past}-05`],
      ['income', '1000000', 'Thưởng', `${past}-06`],
      ['expense', '4000000', 'Ăn uống', `${past}-10`],
      ['expense', '250000', 'Ăn uống', today],
    ] as const) {
      await record(page, workspaceId, {
        kind,
        amount,
        walletId,
        categoryId: categories.get(category)!.id,
        day,
      });
    }
    const plan = await page.request.post(
      `/api/workspaces/${workspaceId}/budget`,
      { data: { method: 'jars' } },
    );
    expect(plan.status(), await plan.text()).toBe(201);

    await page.goto('/budget');
    // This month has no income yet, so the last one stands in.
    await expect(incomeCard(page, today)).toContainText(
      `Tạm tính theo ${pastName}`,
    );
    const picker = page.getByRole('group', { name: 'Chọn tháng' });
    await expect(
      picker.getByRole('button', { name: 'Tháng sau' }),
    ).toBeDisabled();
    await activate(
      picker.getByRole('button', { name: 'Tháng trước' }),
      viewport,
    );

    await expect(page.getByText(`Còn lại của ${pastName}`)).toBeVisible();
    await expect(page.getByText('Tháng đã qua')).toBeVisible();
    await expect(page.locator('[data-bucket-key="essentials"]')).toContainText(
      '4.000.000',
    );
    await expect(page.getByTestId('pace-tick')).toHaveCount(0);
    await expect(page.getByText(/₫\/ngày/)).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Cài đặt ngân sách' }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: '50/30/20' })).toBeDisabled();
    await expect.poll(() => overflow(page)).toBe(0);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-past.png`),
      animations: 'disabled',
      fullPage: true,
    });

    // A tick there keeps the month, and the provisional income follows it.
    await activate(
      incomeCard(page, past).getByRole('checkbox', { name: /Thưởng/ }),
      viewport,
    );
    await expect(page.locator('[data-bucket-key="essentials"]')).toContainText(
      '16.500.000',
    );
    await expect(page.getByText(`Còn lại của ${pastName}`)).toBeVisible();

    await activate(picker.getByRole('button', { name: 'Tháng sau' }), viewport);
    await expect(page.getByText('Nhịp là gì?')).toBeVisible();
    await expect(page.getByTestId('pace-tick')).toHaveCount(4);
    await expect(
      page.getByRole('region', { name: 'Cài đặt ngân sách' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '50/30/20' })).toBeEnabled();
    await expect(page.locator('[data-bucket-key="essentials"]')).toContainText(
      '16.500.000',
    );
  }
});
