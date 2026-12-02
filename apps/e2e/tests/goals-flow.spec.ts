import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

// A phone offers touch; without it a tap is a mouse click.
test.use({ hasTouch: true });

interface Goal {
  id: string;
  kind: string;
  name: string;
  saved: string;
  target: string | null;
  months: number | null;
  auto: { enabled: boolean; amount: string } | null;
}

async function workspaceOf(page: Page) {
  const response = await page.request.get('/api/workspaces');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { workspaces: { id: string }[] };
  return body.workspaces[0]!.id;
}

async function goalsOf(page: Page, workspaceId: string): Promise<Goal[]> {
  const response = await page.request.get(
    `/api/workspaces/${workspaceId}/goals`,
  );
  expect(response.ok(), await response.text()).toBe(true);
  const view = (await response.json()) as {
    emergency: Goal | null;
    goals: Goal[];
  };
  return [...(view.emergency ? [view.emergency] : []), ...view.goals];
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

/** Opens a dropdown of a form and picks the option that starts so. */
async function choose(
  page: Page,
  form: Locator,
  field: string,
  option: string,
  viewport: { width: number },
) {
  await activate(
    form.getByRole('button', { name: new RegExp(`^${field} `) }),
    viewport,
  );
  await activate(
    page.getByRole('option', { name: new RegExp(`^${option}`) }),
    viewport,
  );
}

/**
 * The owner's whole flow on S05 against the real API, at both widths: the fund
 * and a goal are set up, auto-contribution is moved, money goes in and out and
 * shows among the transactions, and the goal is edited and deleted.
 */
test('the owner runs a goal from start to end at both widths', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const layouts = [
    { name: 'desktop', viewport: DESKTOP, ip: '198.51.100.104' },
    { name: 'mobile', viewport: MOBILE, ip: '198.51.100.105' },
  ];

  for (const [index, { name, viewport, ip }] of layouts.entries()) {
    if (index > 0) await page.context().clearCookies();
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    await signUp(page, request);
    await page.setViewportSize(viewport);
    const workspaceId = await workspaceOf(page);
    const goals = () => goalsOf(page, workspaceId);
    const shot = (what: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}-${what}.png`),
        animations: 'disabled',
      });

    // The fund, from the empty screen, in a new wallet.
    await page.goto('/goals');
    await activate(
      page.getByRole('button', { name: 'Tạo quỹ khẩn cấp' }),
      viewport,
    );
    const fundForm = page.getByRole('dialog', { name: 'Tạo quỹ khẩn cấp' });
    await fundForm.getByLabel('Tên ví mới').fill('Quỹ dự phòng');
    await fundForm.getByLabel('Số đã có').fill('5tr');
    await activate(fundForm.getByRole('button', { name: 'Lưu' }), viewport);
    await expect(fundForm).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: /Quỹ khẩn cấp/ }),
    ).toBeVisible();
    expect(await goals()).toMatchObject([
      { kind: 'emergency', saved: '5000000', months: 6 },
    ]);

    // The fund card acts on both layouts, and its form turns between the two.
    await activate(
      page.getByRole('main').getByRole('button', { name: 'Góp thêm' }),
      viewport,
    );
    const turning = page.getByRole('dialog', {
      name: 'Góp thêm vào Quỹ khẩn cấp',
    });
    await activate(turning.getByRole('radio', { name: 'Rút ra' }), viewport);
    await expect(
      page.getByRole('dialog', { name: 'Rút ra từ Quỹ khẩn cấp' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // A goal with auto-contribution from the default cash wallet.
    await activate(
      page.getByRole('button', { name: 'Tạo mục tiêu', exact: true }),
      viewport,
    );
    const goalForm = page.getByRole('dialog', { name: 'Tạo mục tiêu' });
    await goalForm.getByLabel('Tên', { exact: true }).fill('Xe máy');
    await goalForm.getByLabel('Số tiền mục tiêu').fill('30000000');
    await goalForm.getByLabel('Tên ví mới').fill('Tiết kiệm xe');
    await goalForm.getByLabel('Số đã có').fill('2tr');
    await activate(goalForm.getByRole('switch', { name: 'Tự góp' }), viewport);
    await goalForm.getByLabel('Mỗi tháng').fill('1tr');
    await choose(page, goalForm, 'Lấy từ ví', 'Tiền mặt', viewport);
    await shot('form');
    await activate(goalForm.getByRole('button', { name: 'Lưu' }), viewport);
    await expect(goalForm).toHaveCount(0);
    expect((await goals())[1]).toMatchObject({
      name: 'Xe máy',
      saved: '2000000',
      auto: { enabled: true, amount: '1000000' },
    });
    await expectNoSidewaysScroll(page);

    // The card's switch exists on a wide screen only.
    if (viewport.width > 600) {
      const toggle = page.getByRole('switch', { name: 'Tự góp cho Xe máy' });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect((await goals())[1]!.auto).toMatchObject({ enabled: false });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
      await shot('list');
    }

    // Money in and out, from the goal's own screen.
    await activate(page.getByRole('link', { name: 'Xe máy' }), viewport);
    await expect(page).toHaveURL(/\/goals\/[0-9a-f-]{36}$/);
    await activate(page.getByRole('button', { name: 'Góp thêm' }), viewport);
    const add = page.getByRole('dialog', { name: 'Góp thêm vào Xe máy' });
    await add.getByLabel('Số tiền').fill('3000000');
    await choose(page, add, 'Từ ví', 'Tiền mặt', viewport);
    await shot('add');
    await activate(
      add.getByRole('button', { name: 'Góp', exact: true }),
      viewport,
    );
    await expect(add).toHaveCount(0);
    // The toast also has a copy that screen readers announce.
    await expect(page.getByText('Đã góp 3.000.000 ₫').first()).toBeVisible();
    expect((await goals())[1]!.saved).toBe('5000000');

    await activate(page.getByRole('button', { name: 'Rút ra' }), viewport);
    const take = page.getByRole('dialog', { name: 'Rút ra từ Xe máy' });
    await take.getByLabel('Số tiền').fill('9000000');
    await activate(
      take.getByRole('button', { name: 'Rút', exact: true }),
      viewport,
    );
    await expect(
      take.getByText('Chỉ rút được tối đa 5.000.000 ₫.'),
    ).toBeVisible();
    await take.getByLabel('Số tiền').fill('1000000');
    await activate(
      take.getByRole('button', { name: 'Rút', exact: true }),
      viewport,
    );
    await expect(take).toHaveCount(0);
    expect((await goals())[1]!.saved).toBe('4000000');
    await shot('detail');
    await expectNoSidewaysScroll(page);

    // Both transfers show among the transactions.
    await page.goto('/transactions');
    await expect(
      page.getByRole('button', { name: /Chuyển ví.*3\.000\.000/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Chuyển ví.*1\.000\.000/ }),
    ).toBeVisible();

    // Edit, then delete.
    await page.goto('/goals');
    await activate(page.getByRole('link', { name: 'Xe máy' }), viewport);
    await activate(
      page.getByRole('button', { name: 'Sửa mục tiêu' }),
      viewport,
    );
    const edit = page.getByRole('dialog', { name: 'Sửa mục tiêu' });
    await edit.getByLabel('Số tiền mục tiêu').fill('20000000');
    await activate(edit.getByRole('button', { name: 'Lưu' }), viewport);
    await expect(edit).toHaveCount(0);
    await expect(
      page.getByText('trên 20.000.000 ₫', { exact: false }),
    ).toBeVisible();
    expect((await goals())[1]!.target).toBe('20000000');

    await activate(
      page.getByRole('button', { name: 'Sửa mục tiêu' }),
      viewport,
    );
    await activate(
      edit.getByRole('button', { name: 'Xóa mục tiêu' }),
      viewport,
    );
    const confirm = page.getByRole('alertdialog', {
      name: 'Xóa mục tiêu “Xe máy”?',
    });
    await expect(confirm).toBeVisible();
    await shot('delete');
    expect(await goals()).toHaveLength(2);
    await activate(
      confirm.getByRole('button', { name: 'Xóa mục tiêu', exact: true }),
      viewport,
    );
    await expect(page).toHaveURL(/\/goals$/);
    await expect(page.getByText('Chưa có mục tiêu nào có hạn.')).toBeVisible();
    expect((await goals()).map((goal) => goal.kind)).toEqual(['emergency']);
    await shot('after');
  }
});
