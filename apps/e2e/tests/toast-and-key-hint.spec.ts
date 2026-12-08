import { expect, test, type Locator } from '@playwright/test';
import process from 'node:process';
import { signUp } from './sign-up.js';

/** How a Chrome of this machine names the keys. */
const COMMAND = process.platform === 'darwin' ? '⌘' : 'Ctrl';
const PALETTE_KEYS = process.platform === 'darwin' ? '⌘K' : 'Ctrl K';

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function expectApart(first: Locator, second: Locator) {
  const [a, b] = [await boxOf(first), await boxOf(second)];
  const overlap =
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;
  expect(overlap, JSON.stringify({ a, b })).toBe(false);
}

// ADR-027.
test('toasts keep off the buttons of a sheet, and the keys are named for the device', async ({
  page,
  request,
}) => {
  // The API allows only a few sign-ups in a short time from one address, and
  // the other tests have just made theirs. This one counts as another client.
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': '198.51.100.77' });
  await signUp(page, request);
  const form = page.getByRole('dialog', { name: 'Thêm giao dịch' });
  const add = page.getByRole('button', { name: 'Thêm giao dịch' }).first();
  // By text and tag: under a modal, Radix hides the toasts from roles.
  const toasts = page.locator('ol').filter({ has: page.locator('li') });
  const undo = page.getByText('Hoàn tác', { exact: true });
  const topOfToasts = async () => Math.round((await boxOf(toasts)).y);
  const spaceBelowToasts = async () => {
    const box = await boxOf(toasts);
    return Math.round(page.viewportSize()!.height - box.y - box.height);
  };

  await test.step('delete a transaction', async () => {
    await page
      .getByRole('navigation', { name: 'Điều hướng', exact: true })
      .getByRole('link', { name: 'Giao dịch' })
      .click();
    await add.click();
    await form.getByLabel('Số tiền').fill('35000');
    await form.getByLabel('Tên giao dịch').fill('Cà phê');
    await form.getByRole('button', { name: 'Lưu giao dịch' }).click();
    await expect(form).toBeHidden();
    await page
      .getByRole('button')
      .filter({ has: page.getByText('Cà phê', { exact: true }) })
      .first()
      .click();
    await page
      .getByRole('region', { name: 'Chi tiết giao dịch' })
      .getByRole('button', { name: 'Xóa giao dịch' })
      .click();
    await expect(undo).toBeVisible();
    await expect.poll(spaceBelowToasts).toBe(24);
  });

  await test.step('under an open sheet the toasts go to the top', async () => {
    await add.click();
    await expect(form).toBeVisible();
    await expect.poll(topOfToasts).toBe(24);
    for (const name of ['Hủy', 'Lưu giao dịch']) {
      await expectApart(toasts, form.getByRole('button', { name }));
    }
  });

  await test.step('undo works there, and leaves the sheet open', async () => {
    await undo.click();
    await expect(
      page.getByText('Đã khôi phục giao dịch').first(),
    ).toBeVisible();
    await expect(form).toBeVisible();
    await expect.poll(topOfToasts).toBe(24);
  });

  await test.step('they come down when the sheet closes', async () => {
    await form.getByRole('button', { name: 'Hủy' }).click();
    await expect(form).toBeHidden();
    await expect.poll(spaceBelowToasts).toBe(24);
  });

  await test.step('the palette key fits the sidebar at 1440px', async () => {
    // Search and the bell are the side's from 768px (ADR-084).
    await page.setViewportSize({ width: 1440, height: 800 });
    const side = page.locator('aside');
    const search = side.getByRole('button', { name: 'Tìm kiếm' });
    const bell = side.getByRole('button', { name: /^Thông báo/ });
    await expect(search.locator('kbd')).toHaveText(PALETTE_KEYS);
    await expectApart(search, bell);
    await expectApart(
      search,
      page.getByRole('navigation', { name: 'Điều hướng', exact: true }),
    );
    // The rail names it without a key.
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(search.locator('kbd')).toHaveCount(0);
    await expectApart(search, bell);
  });

  await test.step('the parse key fits one line at 320px', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Nhập AI' }).click();
    const text = `${COMMAND} ↵ để phân tích`;
    const hint = page.getByRole('button', { name: text });
    await expect(hint).toBeVisible();
    // The tests have no DOM types, so the page gets its code as text. It
    // counts the lines that the words and the key caps of the button stand on:
    // a cap is taller than the words, so lines are told apart by their middles.
    const lines: unknown = await page.evaluate(
      `(() => {
        const button = Array.from(document.querySelectorAll('button')).find(
          (each) => each.textContent === ${JSON.stringify(text)},
        );
        const range = document.createRange();
        range.selectNodeContents(button);
        const middles = Array.from(
          range.getClientRects(),
          (rect) => rect.top + rect.height / 2,
        ).sort((a, b) => a - b);
        return middles.filter((middle, at) => at === 0 || middle - middles[at - 1] > 8)
          .length;
      })()`,
    );
    expect(lines).toBe(1);
    const box = await boxOf(hint);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  });
});
