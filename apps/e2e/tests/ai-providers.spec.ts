import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const chainOf = (page: Page) =>
  page.getByRole('list', { name: 'Thứ tự dự phòng' });

/** The names in the chain, first to last, the rule engine left out. */
async function chainOrder(page: Page) {
  const entries = await chainOf(page).getByRole('listitem').allInnerTexts();
  return entries.slice(0, -1).map((text) => /Hồ sơ \S+/.exec(text)![0]);
}

const handleOf = (page: Page, name: string) =>
  chainOf(page).getByRole('button', { name: new RegExp(name) });

async function middleOf(target: Locator) {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const orderSaved = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith('/ai-providers/order') && response.ok(),
  );

async function addProfile(
  page: Page,
  name: string,
  protocol: 'OpenAI' | 'Anthropic',
  key: string,
) {
  // The header's button; an empty screen offers it a second time.
  await page.getByRole('button', { name: 'Thêm nhà cung cấp' }).first().click();
  const form = page.getByRole('dialog', { name: 'Thêm nhà cung cấp' });
  await form.getByRole('radio', { name: protocol }).click();
  await form.getByLabel('Tên hiển thị').fill(name);
  await form.getByLabel('API key', { exact: true }).fill(key);
  await form.getByLabel('Model', { exact: true }).fill('model-thu');
  await form
    .getByRole('button', { name: 'Lưu và thêm vào cuối chuỗi' })
    .click();
  await expect(form).toBeHidden();
}

// AC-7 of run 5c: docs/specs/phase-2-ai-quick-add.md, screen S07. No step runs a
// connection test, which would leave this machine.
test('provider profiles are added, reordered, and deleted', async ({
  page,
  request,
  browser,
}) => {
  await signUp(page, request);
  const keys = [
    `sk-e2e-${randomUUID()}-q1w2`,
    `sk-e2e-${randomUUID()}-e3r4`,
  ] as const;
  const quickAdd = page.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
  const addFromQuickAdd = quickAdd.getByRole('button', {
    name: 'Thêm nhà cung cấp AI',
  });
  const nothing = page.getByRole('heading', { name: 'Chưa kết nối AI' });

  await test.step('the account menu opens S07 through "Cài đặt"', async () => {
    await page.getByRole('button', { name: 'Tài khoản' }).click();
    await page
      .getByRole('dialog', { name: 'Tài khoản' })
      .getByRole('button', { name: 'Cài đặt' })
      .click();
    await expect(page).toHaveURL('/settings');
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Nhà cung cấp AI/ })
      .click();
    await expect(page).toHaveURL('/settings/ai-providers');
    await expect(nothing).toBeVisible();
  });

  await test.step('S02 offers to add one while there is none', async () => {
    await page.getByRole('link', { name: 'Tổng quan' }).click();
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    await addFromQuickAdd.click();
    await expect(quickAdd).toBeHidden();
    await expect(page).toHaveURL('/settings/ai-providers?provider=new');
    await page.getByRole('button', { name: 'Đóng' }).click();
    await expect(page).toHaveURL('/settings/ai-providers');
  });

  await test.step('two profiles show only the end of their keys', async () => {
    await addProfile(page, 'Hồ sơ Một', 'OpenAI', keys[0]);
    await addProfile(page, 'Hồ sơ Hai', 'Anthropic', keys[1]);

    await expect(page.getByText('•••• q1w2')).toBeVisible();
    await expect(page.getByText('•••• e3r4')).toBeVisible();
    expect(await chainOrder(page)).toEqual(['Hồ sơ Một', 'Hồ sơ Hai']);
    // As text, because this package has no types of the page.
    const kept = await page.evaluate<string>(`
      JSON.stringify([
        { ...localStorage },
        { ...sessionStorage },
        location.href,
        document.documentElement.innerHTML,
        [...document.querySelectorAll('input')].map((input) => input.value),
      ])
    `);
    for (const key of keys) expect(kept).not.toContain(key);
  });

  await test.step('a drag with the mouse puts the second first', async () => {
    const from = await middleOf(handleOf(page, 'Hồ sơ Hai'));
    const to = await middleOf(handleOf(page, 'Hồ sơ Một'));
    const saved = orderSaved(page);

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();

    await saved;
    await expect
      .poll(() => chainOrder(page))
      .toEqual(['Hồ sơ Hai', 'Hồ sơ Một']);
  });

  await test.step('the new order is there after a reload', async () => {
    await page.reload();
    await expect(chainOf(page)).toBeVisible();
    expect(await chainOrder(page)).toEqual(['Hồ sơ Hai', 'Hồ sơ Một']);
  });

  // A phone with touch, signed in as the same user.
  await test.step('press and hold reorders on a phone, a swipe does not', async () => {
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
      storageState: await page.context().storageState(),
    });
    const screen = await phone.newPage();
    await screen.goto('/settings/ai-providers');
    await expect(chainOf(screen)).toBeVisible();
    await expect(
      screen.getByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeHidden();
    const touch = await phone.newCDPSession(screen);
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      point?: { x: number; y: number },
    ) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: point ? [point] : [],
      });
    let writes = 0;
    screen.on('request', (sent) => {
      if (sent.url().endsWith('/ai-providers/order')) writes += 1;
    });
    const move = async (
      from: { x: number; y: number },
      to: { x: number; y: number },
    ) => {
      for (let step = 1; step <= 10; step += 1) {
        await send('touchMove', {
          x: from.x,
          y: from.y + ((to.y - from.y) * step) / 10,
        });
        await screen.waitForTimeout(16);
      }
    };
    const first = await middleOf(handleOf(screen, 'Hồ sơ Hai'));
    const second = await middleOf(handleOf(screen, 'Hồ sơ Một'));

    // A swipe: the finger moves at once, so no drag starts.
    await send('touchStart', second);
    await move(second, first);
    await send('touchEnd');
    await screen.waitForTimeout(400);
    expect(writes).toBe(0);
    expect(await chainOrder(screen)).toEqual(['Hồ sơ Hai', 'Hồ sơ Một']);

    await screen.evaluate('window.scrollTo(0, 0)');
    const from = await middleOf(handleOf(screen, 'Hồ sơ Một'));
    const to = await middleOf(handleOf(screen, 'Hồ sơ Hai'));
    const saved = orderSaved(screen);
    await send('touchStart', from);
    // Longer than the 250 ms that a drag waits for.
    await screen.waitForTimeout(400);
    await move(from, { x: from.x, y: to.y - 8 });
    await send('touchEnd');
    await saved;
    await expect
      .poll(() => chainOrder(screen))
      .toEqual(['Hồ sơ Một', 'Hồ sơ Hai']);
    await screen.getByRole('button', { name: /Hồ sơ Một.*model-thu/ }).tap();
    const sheet = screen.getByRole('dialog', { name: 'Sửa nhà cung cấp' });
    await expect(
      sheet.getByRole('button', { name: 'Kiểm tra kết nối' }),
    ).toBeVisible();
    await screen.goBack();
    await expect(sheet).toBeHidden();
    await expect(screen).toHaveURL('/settings/ai-providers');
    expect(
      await screen.evaluate<number>(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      ),
    ).toBe(0);
    await phone.close();
  });

  await test.step('S02 offers nothing while there are profiles', async () => {
    await page.getByRole('link', { name: 'Tổng quan' }).click();
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    await expect(quickAdd.getByText('Gõ thử')).toBeVisible();
    await expect(addFromQuickAdd).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  await test.step('both are deleted after a confirmation', async () => {
    await page
      .getByRole('navigation', { name: 'Điều hướng', exact: true })
      .getByRole('link', { name: 'Cài đặt' })
      .click();
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Nhà cung cấp AI/ })
      .click();
    for (const name of ['Hồ sơ Một', 'Hồ sơ Hai']) {
      await page.getByRole('button', { name: `Sửa ${name}` }).click();
      await page.getByRole('button', { name: 'Xóa nhà cung cấp' }).click();
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Xóa nhà cung cấp' })
        .click();
      await expect(
        page.getByRole('button', { name: `Sửa ${name}` }),
      ).toHaveCount(0);
    }
    await expect(nothing).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  await test.step('S02 offers to add one again', async () => {
    await page.getByRole('link', { name: 'Tổng quan' }).click();
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    await expect(addFromQuickAdd).toBeVisible();
  });
});
