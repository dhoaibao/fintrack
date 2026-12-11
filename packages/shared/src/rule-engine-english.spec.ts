import { describe, expect, it } from 'vitest';
import { parseWithRules, type RuleContext } from './rule-engine.js';

const CASH = '11111111-1111-4111-8111-111111111111';
const MOMO = '11111111-1111-4111-8111-111111111112';
const FOOD = '22222222-2222-4222-8222-222222222221';

const context: RuleContext = {
  today: '2026-12-11',
  wallets: [
    { id: CASH, name: 'Cash' },
    { id: MOMO, name: 'MoMo' },
  ],
  categories: [{ id: FOOD, kind: 'expense' }],
  merchantRules: [{ pattern: 'pizza', categoryId: FOOD, walletId: null }],
};

const read = (text: string, language?: 'vi' | 'en') =>
  parseWithRules(text, { ...context, language })[0]!;

describe('quick add in English (ADR-091)', () => {
  it.each([
    ['lunch 2.5m yesterday', 2_500_000n, 'lunch', '2026-12-10'],
    ['coffee 150,000', 150_000n, 'coffee', '2026-12-11'],
    ['salary 25 million', 25_000_000n, 'salary', '2026-12-11'],
    ['rent 3mil', 3_000_000n, 'rent', '2026-12-11'],
    ['Today cf 35k', 35_000n, 'cf', '2026-12-11'],
    ['cf Yesterday 30k', 30_000n, 'cf', '2026-12-10'],
    // As with "hôm nay" beside "hôm qua", today wins.
    ['cf 30k yesterday today', 30_000n, 'cf', '2026-12-11'],
  ])('reads %s', (text, amount, merchant, occurredAt) => {
    expect(read(text)).toMatchObject({ amount, merchant, occurredAt });
  });

  it.each([
    // A number with no unit before other words may count something else.
    'coffee 150,000 usd',
    // Half a million more than the amount that can be read.
    'tv 2m rưỡi',
    // Two amounts leave no telling which one was paid.
    'cloth 2m 3m',
    // 1.5 billion or 1.5 million, and never the bare 1,500 (ADR-093).
    'lunch 1,500m',
    'lunch 1,500 million',
    'lunch 2,000 mil yesterday',
  ])('reads no amount in %s', (text) => {
    expect(read(text).amount).toBeNull();
  });

  // What read an amount before ADR-091 reads the same one.
  it.each([
    ['vải 2m 150k', 150_000n, 'vải 2m'],
    ['gạch 5m2 300k', 300_000n, 'gạch 5m2'],
    ['vải 1,5m 200k', 200_000n, 'vải 1,5m'],
    ['xăng 1,500k', 1_500n, 'xăng'],
    ['banana split 45k', 45_000n, 'banana split'],
    ['cf 1500 M', null, 'cf M'],
  ])('keeps %s as it was', (text, amount, merchant) => {
    expect(read(text)).toMatchObject({ amount, merchant, question: null });
  });

  // The words leave the item, so nothing follows the number to doubt it.
  it('reads a number with no unit that only a date or split word follows', () => {
    expect(read('xăng 1500 today').amount).toBe(1_500n);
    expect(read('split 4 tr').amount).toBeNull();
  });

  it('reads an amount where only the English syntax gives one', () => {
    expect(read('vải 2m')).toMatchObject({
      amount: 2_000_000n,
      merchant: 'vải',
    });
  });

  it.each([
    ['en', 'split', 'What does “split 4” mean?', 'My share', 'Whole bill'],
    ['en', 'chia', 'What does “chia 4” mean?', 'My share', 'Whole bill'],
    ['vi', 'split', '“split 4” nghĩa là gì?', 'Phần tôi', 'Cả bữa'],
    ['vi', 'chia', '“chia 4” nghĩa là gì?', 'Phần tôi', 'Cả bữa'],
    [undefined, 'Chia', '“chia 4” nghĩa là gì?', 'Phần tôi', 'Cả bữa'],
  ] as const)(
    'asks in %s about "%s 4"',
    (language, word, question, mine, whole) => {
      const item = read(`pizza 400k ${word} 4`, language);

      expect(item).toMatchObject({ merchant: 'pizza', categoryId: FOOD });
      expect(item.question?.text).toBe(question);
      expect(item.question?.options.map((each) => each.label)).toEqual([
        mine,
        whole,
      ]);
      expect(item.question?.options[0]?.values).toMatchObject({
        split: { totalAmount: 400_000n, peopleCount: 4 },
      });
    },
  );
});
