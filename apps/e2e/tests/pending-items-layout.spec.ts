import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './sign-up.js';

const LONG_LABEL = 'P'.repeat(60);
const LONG_QUESTION = 'Q'.repeat(200);
const SHOTS = process.env.AC10_SHOTS;

type Question = {
  text: string;
  options: { label: string; values: Record<string, unknown> }[];
};
type Item = { parsed: { question: Question | null } };

/** Gives every question the longest text and labels that the API accepts. */
function stretch(items: Item[]) {
  for (const { parsed } of items) {
    if (!parsed.question) continue;
    parsed.question.text = LONG_QUESTION;
    for (const option of parsed.question.options) option.label = LONG_LABEL;
  }
}

/** Nothing of the card reaches past its right edge, and the page stays put. */
async function expectInside(page: Page, card: Locator) {
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  const edge = box!.x + box!.width;
  for (const target of await card
    .locator('button, select, span, p')
    .elementHandles()) {
    const rect = await target.boundingBox();
    if (rect && rect.width > 0) {
      expect(rect.x + rect.width, 'a child past the card').toBeLessThanOrEqual(
        edge + 1,
      );
    }
  }
  // A string expression: this project's e2e types have no DOM library.
  const overflow = (await page.evaluate(
    'document.documentElement.scrollWidth - window.innerWidth',
  )) as number;
  expect(overflow, 'horizontal scroll of the page').toBeLessThanOrEqual(0);
}

/**
 * The answer buttons of the card, which a finger must be able to hit: 44px on
 * a phone, and the 30px chip of the design elsewhere.
 */
async function expectAnswerTargets(card: Locator, min: number) {
  const answers = card.getByRole('group').getByRole('button');
  expect(await answers.count()).toBeGreaterThan(0);
  for (const button of await answers.all()) {
    const box = await button.boundingBox();
    expect(box!.height, await button.innerText()).toBeGreaterThanOrEqual(min);
  }
}

// AC-10 of the pending-items run: S02 and S03 with the longest labels.
for (const size of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
]) {
  test(`S02 and S03 hold the longest labels on a ${size.name}`, async ({
    page,
    request,
  }) => {
    const index = size.name === 'phone' ? 91 : 92;
    await page.setExtraHTTPHeaders({
      'x-forwarded-for': `198.51.100.${index}`,
    });
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.route('**/quick-add/parses', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const response = await route.fetch();
      const body = await response.json();
      stretch(body.items);
      await route.fulfill({ response, json: body });
    });
    await page.route('**/quick-add/parses/pending', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      stretch(body.items);
      await route.fulfill({ response, json: body });
    });
    const shot = async (name: string) => {
      if (SHOTS) {
        await page.screenshot({ path: `${SHOTS}/${size.name}-${name}.png` });
      }
    };
    await signUp(page, request);
    const sheet = page.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });

    await test.step('S02 with a partial save on offer', async () => {
      await page.getByRole('button', { name: 'Nhập AI' }).click();
      const field = sheet.getByRole('textbox', { name: 'Câu cần nhập' });
      await field.fill('cf 35k, lẩu 420k chia 4');
      if (size.name === 'phone') {
        await sheet
          .getByRole('button', { name: 'Phân tích', exact: true })
          .click();
      } else {
        await field.press('Control+Enter');
      }
      const hotpot = sheet.getByRole('listitem', { name: 'lẩu' });
      await expect(hotpot).toBeVisible();
      await sheet
        .getByRole('listitem', { name: 'cf' })
        .getByRole('button', { name: /^Danh mục/ })
        .click();
      await page.getByRole('option', { name: 'Ăn uống', exact: true }).click();
      await expect(
        sheet.getByRole('button', {
          name: size.name === 'phone' ? 'Lưu 1 khoản' : 'Lưu 1 khoản đã chắc',
        }),
      ).toBeVisible();
      await expectInside(page, hotpot);
      await expectAnswerTargets(hotpot, size.name === 'phone' ? 43.5 : 29.5);
      await shot('s02');
      for (const name of size.name === 'phone'
        ? ['Lưu 1 khoản', 'Lưu cả 2']
        : ['Lưu 1 khoản đã chắc', 'Lưu 2 giao dịch']) {
        const box = await sheet.getByRole('button', { name }).boundingBox();
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
        expect(box!.height).toBeGreaterThanOrEqual(35.5);
      }
    });

    await test.step('S03 lists the waiting item', async () => {
      await sheet
        .getByRole('button', {
          name: size.name === 'phone' ? 'Lưu 1 khoản' : 'Lưu 1 khoản đã chắc',
        })
        .click();
      await expect(sheet).toBeHidden();
      const pending = page.getByRole('region', { name: /Cần xác nhận/ });
      const hotpot = pending.getByRole('listitem', { name: 'lẩu' });
      await expect(hotpot).toBeVisible();
      await expectInside(page, hotpot);
      const save = hotpot.getByRole('button', { name: 'Lưu giao dịch' });
      const box = await save.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(
        size.name === 'phone' ? 43.5 : 29.5,
      );
      const remove = await hotpot
        .getByRole('button', { name: 'Bỏ khoản này' })
        .boundingBox();
      expect(remove!.height).toBeGreaterThanOrEqual(
        size.name === 'phone' ? 43.5 : 29.5,
      );
      await shot('s03');
    });
  });
}
