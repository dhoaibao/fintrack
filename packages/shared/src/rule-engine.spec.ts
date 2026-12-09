import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  parseItemsWithRules,
  parseWithRules,
  type RuleContext,
} from './rule-engine.js';
import { parsedTxSchema, type ParsedTx } from './schemas/parsed-tx.js';
import { createTransactionInputSchema } from './schemas/transaction.js';

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const cash = { id: id(1), name: 'Tiền mặt' };
const momo = { id: id(2), name: 'MoMo' };
const coffee = { id: id(11), kind: 'expense' as const };
const salary = { id: id(12), kind: 'income' as const };

const context: RuleContext = {
  today: '2026-11-28',
  wallets: [cash, momo],
  categories: [coffee, salary],
  merchantRules: [
    { pattern: 'cf', categoryId: coffee.id, walletId: null },
    { pattern: 'grab', categoryId: coffee.id, walletId: momo.id },
    { pattern: 'lương', categoryId: salary.id, walletId: null },
  ],
};

/** Parses, and checks that every item returned is a valid ParsedTx. */
function parse(text: string, overrides: Partial<RuleContext> = {}): ParsedTx[] {
  const items = parseWithRules(text, { ...context, ...overrides });
  for (const item of items) {
    expect(parsedTxSchema.decode(z.encode(parsedTxSchema, item))).toEqual(item);
  }
  return items;
}

function parseOne(
  text: string,
  overrides: Partial<RuleContext> = {},
): ParsedTx {
  const items = parse(text, overrides);
  expect(items).toHaveLength(1);
  return items[0] as ParsedTx;
}

describe('parseWithRules', () => {
  it('reads a certain item', () => {
    expect(parseOne('cf 35k')).toEqual({
      kind: 'expense',
      amount: 35000n,
      merchant: 'cf',
      categoryId: coffee.id,
      walletId: cash.id,
      occurredAt: '2026-11-28',
      split: null,
      confidence: 1,
      question: null,
    });
  });

  it('returns one item for each part of the sentence', () => {
    expect(
      parse('cf 35k, grab 52k momo\nxăng 80k').map((i) => i.amount),
    ).toEqual([35000n, 52000n, 80000n]);
    expect(parse('  ')).toEqual([]);
  });

  it.each<[string, bigint | null, string | null]>([
    ['xăng 1500 k', 1500000n, 'xăng'],
    ['nhà 2 tr 5', 2500000n, 'nhà'],
    ['cf 35000 đ', 35000n, 'cf'],
    ['cf 35k 40k', null, 'cf'],
    ['cf 2 tr 5 k', null, 'cf'],
    ['cf 35', null, 'cf 35'],
    ['35k', 35000n, null],
  ])('reads the amount of %j', (text, amount, merchant) => {
    expect(parseOne(text)).toMatchObject({ amount, merchant });
  });

  it.each([
    'cf 1.250 tr',
    'cf 2000 triệu',
    'cf 2000 TRIỆU'.normalize('NFD'),
    'cf 2000 trieu',
    'cf 5000 nghìn',
    'cf 5000 ngàn',
    'cf 1500 tỷ',
    'cf 1500 tỉ',
    'cf 5000 trăm',
    'cf 2tr rưỡi',
    'cf 2 tr ruoi',
    'cf 35000 tr.',
    'cf 35000 tr/người',
    'cf 1.250 trđ',
    'cf 2.000 kđ',
    'cf 2000 usd',
    'cf 5000 đô',
    'cf 2000 tỏi',
    'cf 1500 M',
    'cf 35000 trà đá',
    'cf 2tr rưởi',
  ])('gives no amount for %j, whatever has been learned', (text) => {
    // A pattern learned from such an item must not make the next one certain.
    const learned = parseOne(text, { merchantRules: [] }).merchant ?? '';
    const item = parseOne(text, {
      merchantRules: [
        { pattern: learned, categoryId: coffee.id, walletId: null },
      ],
    });
    expect(item).toMatchObject({
      amount: null,
      categoryId: coffee.id,
      confidence: 0,
    });
  });

  it('offers no split of an amount that was cut short', () => {
    expect(parseOne('cf 1.250 tr chia 3')).toMatchObject({
      amount: null,
      question: null,
    });
  });

  it.each([
    'cf 35000',
    'cf 35.000 hôm qua',
    'cf 35000 momo',
    'cf 35000 chia 2 tiền mặt',
    'cf 35000 đ kem',
    'cf 35000đ rất ngon',
    'cf 35k đá',
  ])('reads the amount of %j', (text) => {
    expect(parseOne(text).amount).toBe(35000n);
  });

  it('does not count the words of a wallet name as later words', () => {
    const bank = { id: id(3), name: 'TR Bank' };
    expect(
      parseOne('cf 35000 TR Bank', { wallets: [cash, bank] }),
    ).toMatchObject({ amount: 35000n, walletId: bank.id, confidence: 1 });
  });

  it('matches patterns and names without regard to case or Unicode form', () => {
    const item = parseOne('CF 3 CỦ TIỀN MẶT'.normalize('NFD'), {
      wallets: [momo, cash],
    });
    expect(item).toMatchObject({
      amount: 3000000n,
      categoryId: coffee.id,
      walletId: cash.id,
    });
  });

  it.each<[string, Partial<RuleContext>, string]>([
    ['cf', {}, 'no amount'],
    ['trà đá 5k', {}, 'no category'],
    ['cf 35k momo tiền mặt', {}, 'two wallet names'],
    ['cf 35k', { wallets: [] }, 'no wallet at all'],
    ['cf 35k chia 2', {}, 'an open question'],
  ])('is not certain for %j (%s)', (text, overrides) => {
    expect(parseOne(text, overrides).confidence).toBe(0);
  });

  it('does not take a part of a word as a pattern or a name', () => {
    expect(parseOne('cfx 35k momox')).toMatchObject({
      merchant: 'cfx momox',
      categoryId: null,
      walletId: cash.id,
    });
  });

  describe('wallet', () => {
    it('is the one named in the item', () => {
      expect(parseOne('cf 35k MoMo').walletId).toBe(momo.id);
    });

    it('is else the one of the merchant rule', () => {
      expect(parseOne('grab 52k').walletId).toBe(momo.id);
    });

    it('is else the oldest, also when the rule wallet is gone', () => {
      expect(parseOne('cf 35k').walletId).toBe(cash.id);
      expect(parseOne('grab 52k', { wallets: [cash] }).walletId).toBe(cash.id);
    });

    it('is unknown when one wallet name holds another', () => {
      const wallets = [cash, { id: id(3), name: 'Tiền mặt công ty' }];
      expect(parseOne('cf 35k tiền mặt công ty', { wallets })).toMatchObject({
        walletId: null,
        merchant: 'cf',
      });
    });
  });

  describe('words of a wallet name', () => {
    const named = (name: string) => ({ wallets: [cash, { id: id(3), name }] });

    it('are never the amount', () => {
      expect(parseOne('cf Quỹ 2026', named('Quỹ 2026'))).toMatchObject({
        amount: null,
        walletId: id(3),
        confidence: 0,
      });
      expect(parseOne('cf 35k Quỹ 2026', named('Quỹ 2026'))).toMatchObject({
        amount: 35000n,
        walletId: id(3),
        confidence: 1,
      });
    });

    it('are never a date', () => {
      expect(
        parseOne('cf 35k Quỹ Hôm Qua', named('Quỹ Hôm Qua')),
      ).toMatchObject({
        occurredAt: '2026-11-28',
        walletId: id(3),
        confidence: 1,
      });
      expect(
        parseOne('cf 35k hôm qua Quỹ Hôm Qua', named('Quỹ Hôm Qua')).occurredAt,
      ).toBe('2026-11-27');
    });

    it('are never a split', () => {
      expect(parseOne('cf 35k Quỹ chia 4', named('Quỹ chia 4'))).toMatchObject({
        amount: 35000n,
        question: null,
        confidence: 1,
      });
    });
  });

  describe('date', () => {
    it.each([
      ['2026-11-28', '2026-11-27'],
      ['2026-01-01', '2025-12-31'],
      ['2026-03-01', '2026-02-28'],
      ['2028-03-01', '2028-02-29'],
    ])('takes "hôm qua" on %s as %s', (today, expected) => {
      expect(parseOne('cf hôm qua 35k', { today })).toMatchObject({
        occurredAt: expected,
        merchant: 'cf',
        confidence: 1,
      });
    });

    it('is today with "hôm nay", also next to "hôm qua"', () => {
      expect(parseOne('cf 35k hôm nay').occurredAt).toBe('2026-11-28');
      expect(parseOne('cf 35k hôm qua hôm nay').occurredAt).toBe('2026-11-28');
    });

    it('rejects a today that is not a date', () => {
      expect(() =>
        parseWithRules('cf 35k', { ...context, today: 'nay' }),
      ).toThrow();
    });
  });

  describe('split', () => {
    // ADR-028: the comma used to make "chia 3" an item of its own.
    it('asks the same when a comma stands before "chia N"', () => {
      const item = parseOne('tiền phòng khách sạn 900k, chia 3');

      expect(item).toMatchObject({
        amount: 900000n,
        merchant: 'tiền phòng khách sạn',
        question: { text: '“chia 3” nghĩa là gì?' },
      });
      expect(item.question!.options[0]).toEqual({
        label: 'Phần tôi',
        values: {
          amount: 300000n,
          split: { totalAmount: 900000n, peopleCount: 3 },
        },
      });
    });

    // ADR-029: "người" stays with the title, as when there is no comma.
    it('reads one bill when a comma stands before "chia N người"', () => {
      const item = parseOne('karaoke 600k, chia 3 người');

      expect(item).toMatchObject({
        amount: 600000n,
        merchant: 'karaoke người',
        question: {
          text: '“chia 3” nghĩa là gì?',
          options: [
            {
              label: 'Phần tôi',
              values: {
                amount: 200000n,
                split: { totalAmount: 600000n, peopleCount: 3 },
              },
            },
            { label: 'Cả bữa', values: { amount: 600000n, split: null } },
          ],
        },
      });
    });

    it('asks what "chia N" means, with the share rounded down', () => {
      const item = parseOne('cf 100k chia 3');
      expect(item).toMatchObject({
        amount: 100000n,
        merchant: 'cf',
        split: null,
        confidence: 0,
      });
      expect(item.question).toEqual({
        text: '“chia 3” nghĩa là gì?',
        options: [
          {
            label: 'Phần tôi',
            values: {
              amount: 33333n,
              split: { totalAmount: 100000n, peopleCount: 3 },
            },
          },
          { label: 'Cả bữa', values: { amount: 100000n, split: null } },
        ],
      });
    });

    it('asks nothing without an amount', () => {
      expect(parseOne('lẩu chia 4')).toMatchObject({
        amount: null,
        merchant: 'lẩu',
        split: null,
        question: null,
      });
    });

    it('leaves nothing to split when a share would be 0', () => {
      expect(parseOne('cf 0,05k chia 100')).toMatchObject({
        amount: null,
        split: null,
        question: null,
        confidence: 0,
      });
    });

    it('leaves a shared income to the user', () => {
      expect(parseOne('lương 10tr chia 2')).toMatchObject({
        kind: 'income',
        amount: null,
        split: null,
        question: null,
        confidence: 0,
      });
    });

    it('gives no amount when the item splits twice', () => {
      expect(parseOne('cf 420k chia 4 chia 2')).toMatchObject({
        amount: null,
        question: null,
        confidence: 0,
      });
    });

    it.each(['cf 35k chia 1', 'cf 35k chia 101'])(
      'does not read %j as a split',
      (text) => {
        expect(parseOne(text)).toMatchObject({
          question: null,
          categoryId: null,
        });
      },
    );
  });

  describe('merchant', () => {
    it('keeps up to 100 characters and drops anything longer', () => {
      expect(parseOne(`${'a'.repeat(100)} 35k`).merchant).toHaveLength(100);
      expect(parseOne(`${'a'.repeat(101)} 35k`).merchant).toBeNull();
    });

    describe('title of a rule', () => {
      const rules = (title?: string | null): RuleContext['merchantRules'] => [
        { pattern: 'bun rieu', categoryId: coffee.id, walletId: null, title },
      ];

      it('is the merchant of a certain item that the rule matches', () => {
        const item = parseOne('bun rieu 35k', {
          merchantRules: rules('Bún riêu'),
        });
        expect(item).toMatchObject({
          merchant: 'Bún riêu',
          confidence: 1,
          categoryId: coffee.id,
        });
        const [read] = parseItemsWithRules('bun rieu 35k', {
          ...context,
          merchantRules: rules('Bún riêu'),
        });
        expect(read?.pattern).toBe('bun rieu');
      });

      it.each([
        ['null', null],
        ['absent', undefined],
        ['blank', '  '],
        ['over 100 characters', 'b'.repeat(101)],
      ])('leaves the typed words when it is %s', (_name, title) => {
        expect(
          parseOne('bun rieu 35k', { merchantRules: rules(title) }),
        ).toMatchObject({ merchant: 'bun rieu', confidence: 1 });
      });

      it('is not used for words that no rule matches', () => {
        expect(
          parseOne('bun bo 35k', { merchantRules: rules('Bún riêu') }),
        ).toMatchObject({ merchant: 'bun bo', categoryId: null });
      });
    });

    it('may be missing from an item that a manual transaction accepts', () => {
      const item = parseOne(`${'a'.repeat(101)} 35k`);
      const manual = createTransactionInputSchema.safeParse({
        kind: item.kind,
        amount: String(item.amount),
        walletId: item.walletId,
        categoryId: coffee.id,
        occurredAt: `${item.occurredAt}T05:00:00Z`,
      });
      expect(manual.success).toBe(true);
    });
  });
});
