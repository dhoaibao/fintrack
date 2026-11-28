import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  parsedTxSchema,
  providerParsedTxSchema,
  type ParsedTx,
  type ParsedTxWire,
} from './parsed-tx.js';
import { createTransactionInputSchema } from './transaction.js';

const walletId = '11111111-1111-4111-8111-111111111111';
const categoryId = '22222222-2222-4222-8222-222222222222';

/** An item as a provider would send it. */
function wire(overrides: Partial<ParsedTxWire> = {}): ParsedTxWire {
  return {
    kind: 'expense',
    amount: '35000',
    merchant: 'cf',
    categoryId,
    walletId,
    occurredAt: '2026-11-28',
    split: null,
    confidence: 0.8,
    question: null,
    ...overrides,
  };
}

describe('parsedTxSchema', () => {
  it('reads money as bigint and writes it back as a digit string', () => {
    const item = parsedTxSchema.parse(
      wire({ split: { totalAmount: '70000', peopleCount: 2 } }),
    );
    expect(item.amount).toBe(35000n);
    expect(item.split).toEqual({ totalAmount: 70000n, peopleCount: 2 });
    expect(z.encode(parsedTxSchema, item)).toEqual(
      wire({ split: { totalAmount: '70000', peopleCount: 2 } }),
    );
  });

  it('drops extra fields', () => {
    expect(parsedTxSchema.parse({ ...wire(), extra: 'x' })).not.toHaveProperty(
      'extra',
    );
  });

  it('turns a blank merchant into null, also in an option', () => {
    const item = parsedTxSchema.parse(
      wire({
        merchant: '   ',
        question: {
          text: 'Quán nào?',
          options: [
            { label: 'Không rõ', values: { merchant: ' ' } },
            { label: 'Highlands', values: { merchant: ' Highlands ' } },
          ],
        },
      }),
    );
    expect(item.merchant).toBeNull();
    expect(item.question?.options.map((o) => o.values.merchant)).toEqual([
      null,
      'Highlands',
    ]);
    const roundTrip = parsedTxSchema.parse(z.encode(parsedTxSchema, item));
    expect(roundTrip).toEqual(item);
  });

  it('gives an item that, once filled, a manual transaction accepts', () => {
    const item = parsedTxSchema.parse(
      wire({ merchant: ' ', amount: null, categoryId: null }),
    );
    const manual = createTransactionInputSchema.safeParse({
      kind: item.kind,
      amount: '35000',
      walletId: item.walletId,
      categoryId,
      occurredAt: `${item.occurredAt}T05:00:00Z`,
      ...(item.merchant === null ? {} : { title: item.merchant }),
    });
    expect(manual.success).toBe(true);
  });

  it.each<[string, Partial<ParsedTxWire>]>([
    ['a transfer', { kind: 'transfer' as never }],
    ['a zero amount', { amount: '0' }],
    ['a numeric amount', { amount: 35000 as never }],
    ['a merchant over 100 characters', { merchant: 'a'.repeat(101) }],
    [
      'an income with a split',
      { kind: 'income', split: { totalAmount: '70000', peopleCount: 2 } },
    ],
    [
      'an amount over the split total',
      { split: { totalAmount: '30000', peopleCount: 2 } },
    ],
    [
      'an option that gives an income a split',
      {
        kind: 'income',
        question: {
          text: 'Chia?',
          options: [
            {
              label: 'Chia đôi',
              values: { split: { totalAmount: '35000', peopleCount: 2 } },
            },
            { label: 'Không', values: {} },
          ],
        },
      },
    ],
    [
      'an option that turns a split into an income',
      {
        split: { totalAmount: '70000', peopleCount: 2 },
        question: {
          text: 'Loại?',
          options: [
            { label: 'Thu', values: { kind: 'income' } },
            { label: 'Chi', values: {} },
          ],
        },
      },
    ],
    [
      'a question with one option',
      { question: { text: 'Sao?', options: [{ label: 'A', values: {} }] } },
    ],
    [
      'an option without an amount on an item with a split',
      {
        split: { totalAmount: '70000', peopleCount: 2 },
        question: {
          text: 'Chia?',
          options: [
            { label: 'Phần tôi', values: { amount: '35000' } },
            { label: 'Cả bữa', values: { split: null } },
          ],
        },
      },
    ],
    [
      'splits with two totals',
      {
        split: { totalAmount: '70000', peopleCount: 2 },
        question: {
          text: 'Chia?',
          options: [
            {
              label: 'A',
              values: {
                amount: '35000',
                split: { totalAmount: '80000', peopleCount: 2 },
              },
            },
            { label: 'B', values: { amount: '35000' } },
          ],
        },
      },
    ],
  ])('rejects %s', (_name, overrides) => {
    expect(parsedTxSchema.safeParse(wire(overrides)).success).toBe(false);
  });

  const thirds = { totalAmount: '100000', peopleCount: 3 };
  /** A stored "chia 3" item, with the split in it or only in an option. */
  const stored = (
    base: 'split' | 'whole',
    amounts: { item: string | null; mine: string; whole: string },
  ): Partial<ParsedTxWire> => ({
    amount: amounts.item,
    split: base === 'split' ? thirds : null,
    question: {
      text: 'Chia?',
      options: [
        { label: 'Phần tôi', values: { amount: amounts.mine, split: thirds } },
        { label: 'Cả bữa', values: { amount: amounts.whole, split: null } },
      ],
    },
  });
  const right = { mine: '33333', whole: '100000' };

  it.each([
    ['a split item', stored('split', { item: '33333', ...right })],
    ['a split in an option', stored('whole', { item: '100000', ...right })],
  ])('accepts the derived amounts of %s', (_name, overrides) => {
    expect(parsedTxSchema.safeParse(wire(overrides)).success).toBe(true);
  });

  it.each<[string, Partial<ParsedTxWire>]>([
    [
      'a share as the whole bill, on a split item',
      stored('split', { item: '33333', mine: '33333', whole: '33333' }),
    ],
    [
      'a share as the whole bill, with a split in an option',
      stored('whole', { item: '100000', mine: '33333', whole: '33333' }),
    ],
    [
      'a share on an unsplit item',
      stored('whole', { item: '33333', ...right }),
    ],
    [
      'another amount on a split item',
      stored('split', { item: '40000', ...right }),
    ],
    ['no amount on a split item', stored('split', { item: null, ...right })],
    [
      'a split whose share would be 0',
      { amount: null, split: { totalAmount: '50', peopleCount: 100 } },
    ],
  ])('rejects %s', (_name, overrides) => {
    expect(parsedTxSchema.safeParse(wire(overrides)).success).toBe(false);
  });

  const badSplits: [string, { totalAmount: string; peopleCount: number }][] = [
    ['no people', { totalAmount: '70000', peopleCount: 0 }],
    ['part of a person', { totalAmount: '70000', peopleCount: 2.5 }],
    ['no number of people', { totalAmount: '70000', peopleCount: NaN }],
    ['a total that is not money', { totalAmount: '7e4', peopleCount: 2 }],
  ];

  describe.each(badSplits)('with %s', (_name, split) => {
    const inItem = { split };
    const inOption = {
      question: {
        text: 'Chia?',
        options: [
          { label: 'A', values: { split } },
          { label: 'B', values: {} },
        ],
      },
    };

    it.each([inItem, inOption])('fails to read, without throwing', (from) => {
      expect(parsedTxSchema.safeParse(wire(from)).success).toBe(false);
      expect(providerParsedTxSchema.safeParse(wire(from)).success).toBe(false);
    });

    it.each([inItem, inOption])('fails to write, without throwing', (from) => {
      const item = parsedTxSchema.parse(wire());
      const broken = {
        ...item,
        ...(JSON.parse(JSON.stringify(from)) as object),
      } as ParsedTx;
      expect(z.safeEncode(parsedTxSchema, broken).success).toBe(false);
    });
  });

  it('writes an item whose option fields are set to undefined', () => {
    const item = fromProvider({
      question: {
        text: 'Chia?',
        options: [
          { label: 'A', values: { split: thirds } },
          { label: 'B', values: {} },
        ],
      },
    });
    const [mine, whole] = item.question?.options ?? [];
    const result = z.safeEncode(parsedTxSchema, {
      ...item,
      question: {
        text: 'Chia?',
        options: [
          mine!,
          {
            label: 'B',
            values: { ...whole!.values, split: undefined, kind: undefined },
          },
        ],
      },
    });
    expect(result.data).toEqual(z.encode(parsedTxSchema, item));
  });

  it('takes an option field set to undefined as not set', () => {
    const item = parsedTxSchema.parse(
      wire({
        question: {
          text: 'Ngày nào?',
          options: [
            { label: 'A', values: { occurredAt: undefined } },
            { label: 'B', values: { split: undefined } },
          ],
        },
      }),
    );
    expect(item.question?.options.map(({ values }) => values)).toStrictEqual([
      {},
      {},
    ]);
  });

  it('does not throw on an undefined split next to a real one', () => {
    const result = providerParsedTxSchema.safeParse(
      wire({
        question: {
          text: 'Chia?',
          options: [
            { label: 'A', values: { split: thirds } },
            { label: 'B', values: { split: undefined, amount: undefined } },
          ],
        },
      }),
    );
    expect(result.data && choices(result.data)?.[1]).toEqual({
      amount: 100000n,
      split: null,
    });
  });
});

/** What a provider returns, read, and checked against `parsedTxSchema`. */
function fromProvider(overrides: Partial<ParsedTxWire>): ParsedTx {
  const item = providerParsedTxSchema.parse(wire(overrides));
  expect(parsedTxSchema.decode(z.encode(parsedTxSchema, item))).toEqual(item);
  return item;
}

/** The amount and split of the item once each option is chosen. */
function choices(item: ParsedTx) {
  return item.question?.options.map(({ values }) => {
    const { amount, split } = { ...item, ...values };
    return { amount, split };
  });
}

describe('providerParsedTxSchema', () => {
  it.each(['34000', '200000', null])(
    'replaces the amount %j of a split with the share, rounded down',
    (amount) => {
      const item = fromProvider({
        amount,
        split: { totalAmount: '100000', peopleCount: 3 },
      });
      expect(item.amount).toBe(33333n);
    },
  );

  // Whatever the provider says an unsplit choice costs, it costs the total: its
  // own figure may already be one share.
  const sent = [
    {},
    { amount: '33333' },
    { amount: '900000' },
    { amount: null },
  ];
  const thirds = { totalAmount: '100000', peopleCount: 3 };
  const share = {
    amount: 33333n,
    split: { totalAmount: 100000n, peopleCount: 3 },
  };
  const whole = { amount: 100000n, split: null };

  it.each(sent)(
    'gives the total to an option that removes a split, sent %j',
    (amount) => {
      const item = fromProvider({
        amount: '33333',
        split: thirds,
        question: {
          text: 'Chia?',
          options: [
            { label: 'Phần tôi', values: amount },
            { label: 'Cả bữa', values: { ...amount, split: null } },
          ],
        },
      });
      expect(item.amount).toBe(33333n);
      expect(choices(item)).toEqual([share, whole]);
    },
  );

  it.each(sent)(
    'gives the total to every unsplit choice when only an option splits, sent %j',
    (amount) => {
      const item = fromProvider({
        amount: '33333',
        question: {
          text: 'Chia?',
          options: [
            { label: 'Phần tôi', values: { split: thirds } },
            { label: 'Cả bữa', values: { ...amount, split: null } },
            { label: 'Cả bữa, quán khác', values: { merchant: 'khác' } },
          ],
        },
      });
      expect(item.amount).toBe(100000n);
      expect(choices(item)).toEqual([share, whole, whole]);
    },
  );

  it('keeps the amounts of an item that has no split', () => {
    const item = fromProvider({
      amount: '35000',
      question: {
        text: 'Ly nào?',
        options: [
          { label: 'Lớn', values: { amount: '45000' } },
          { label: 'Nhỏ', values: {} },
        ],
      },
    });
    expect(choices(item)?.map(({ amount }) => amount)).toEqual([
      45000n,
      35000n,
    ]);
  });

  it.each<[string, Partial<ParsedTxWire>]>([
    [
      'the item and an option',
      {
        split: thirds,
        question: {
          text: 'Chia?',
          options: [
            {
              label: 'A',
              values: { split: { totalAmount: '60000', peopleCount: 3 } },
            },
            { label: 'B', values: {} },
          ],
        },
      },
    ],
    [
      'two options',
      {
        question: {
          text: 'Chia?',
          options: [
            { label: 'A', values: { split: thirds } },
            {
              label: 'B',
              values: { split: { totalAmount: '60000', peopleCount: 3 } },
            },
          ],
        },
      },
    ],
  ])('refuses two totals, in %s', (_name, overrides) => {
    expect(providerParsedTxSchema.safeParse(wire(overrides)).success).toBe(
      false,
    );
  });

  it('drops a zero share also next to an option that removes the split', () => {
    const split = { totalAmount: '50', peopleCount: 100 };
    const item = fromProvider({
      amount: '50',
      split,
      question: {
        text: 'Chia?',
        options: [
          { label: 'Phần tôi', values: {} },
          { label: 'Cả bữa', values: { split: null } },
        ],
      },
    });
    expect(item).toMatchObject({ amount: null, split: null, question: null });
  });

  it('refuses a split on an income, also one that would give 0', () => {
    const result = providerParsedTxSchema.safeParse(
      wire({
        kind: 'income',
        split: { totalAmount: '50', peopleCount: 100 },
      }),
    );
    expect(result.success).toBe(false);
  });

  it.each<[string, Partial<ParsedTxWire>]>([
    [
      'the item',
      { amount: null, split: { totalAmount: '50', peopleCount: 100 } },
    ],
    [
      'an option',
      {
        question: {
          text: 'Chia?',
          options: [
            {
              label: 'Phần tôi',
              values: { split: { totalAmount: '50', peopleCount: 100 } },
            },
            { label: 'Cả bữa', values: {} },
          ],
        },
      },
    ],
  ])(
    'drops split, question, and amount on a zero share in %s',
    // No `amount` is needed in the option: the share replaces it.
    (_name, from) => {
      const item = fromProvider(from);
      expect(item).toMatchObject({ amount: null, split: null, question: null });
    },
  );
});
