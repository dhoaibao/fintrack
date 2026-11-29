import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  parseItemsWithRules,
  parseWithRules,
  type RuleContext,
} from '../rule-engine.js';
import type { ParsedTx } from './parsed-tx.js';
import {
  baselineOf,
  compareWithBaseline,
  isCorrectOnFirstTry,
  parseQuickAddInputSchema,
  canKeepItems,
  quickAddParseSchema,
  saveQuickAddInputSchema,
  savedItemSchema,
  type SaveQuickAddItem,
} from './quick-add.js';

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CASH = id(1);
const MOMO = id(2);
const FOOD = id(11);

const context: RuleContext = {
  today: '2026-11-28',
  wallets: [{ id: CASH, name: 'Tiền mặt' }],
  categories: [{ id: FOOD, kind: 'expense' }],
  merchantRules: [
    { pattern: 'cf', categoryId: FOOD, walletId: null },
    { pattern: 'lẩu', categoryId: FOOD, walletId: null },
  ],
};

const parsed = parseWithRules('cf 35k, lẩu 420k chia 4', context) as [
  ParsedTx,
  ParsedTx,
];
const [coffee, hotpot] = parsed;

const base = {
  kind: 'expense' as const,
  categoryId: FOOD,
  walletId: CASH,
  occurredAt: '2026-11-28',
};
const savedCoffee: SaveQuickAddItem = {
  ...base,
  index: 0,
  option: null,
  amount: 35000n,
  title: 'cf',
  split: null,
};
const savedShare: SaveQuickAddItem = {
  ...base,
  index: 1,
  option: 0,
  amount: 105000n,
  title: 'lẩu',
  split: { totalAmount: 420000n, peopleCount: 4 },
};
const wireCoffee = { ...savedCoffee, amount: '35000' };

describe('pending save items', () => {
  const pending = {
    ...wireCoffee,
    index: 1,
    amount: null,
    categoryId: null,
    walletId: null,
  };

  it('accepts an existing save without pending items', () => {
    expect(
      saveQuickAddInputSchema.safeParse({ items: [wireCoffee] }).success,
    ).toBe(true);
  });

  it('rejects duplicate indexes across saved and pending items', () => {
    const result = saveQuickAddInputSchema.safeParse({
      items: [wireCoffee],
      pending: [{ ...pending, index: 0 }],
    });
    expect(issuePaths(result)).toContain('pending.0.index');
  });

  it('accepts the maximum total number of distinct items and rejects duplicates', () => {
    const waiting = Array.from({ length: 19 }, (_, i) => ({
      ...pending,
      index: i + 1,
    }));
    expect(
      saveQuickAddInputSchema.safeParse({
        items: [wireCoffee],
        pending: waiting,
      }).success,
    ).toBe(true);
    expect(
      saveQuickAddInputSchema.safeParse({
        items: [wireCoffee],
        pending: [...waiting, pending],
      }).success,
    ).toBe(false);
  });
});

function issuePaths(result: z.ZodSafeParseResult<unknown>) {
  return result.error?.issues.map((issue) => issue.path.join('.'));
}

describe('parseQuickAddInputSchema', () => {
  const items = (count: number) => Array(count).fill('cf 1k').join(', ');

  it.each<[string, string]>([
    ['500 characters', 'a'.repeat(500)],
    ['500 characters inside spaces', `  ${'a'.repeat(500)}  `],
    ['20 items', items(20)],
    ['an emoji', 'cf \u{1F375} 35k'],
  ])('accepts %s', (_case, text) => {
    expect(parseQuickAddInputSchema.safeParse({ text }).success).toBe(true);
  });

  it.each<[string, string]>([
    ['501 characters', 'a'.repeat(501)],
    ['21 items', items(21)],
    ['no text', ''],
    ['only spaces', '   '],
    ['only separators', ', ,\n,'],
    ['a NUL', 'cf\u0000 35k'],
    ['half of a surrogate pair', 'cf \ud800 35k'],
  ])('rejects %s at text', (_case, text) => {
    expect(issuePaths(parseQuickAddInputSchema.safeParse({ text }))).toContain(
      'text',
    );
  });

  // ADR-028: "chia 2" joins the item before it, so it does not count.
  it('counts a split part with the item before it', () => {
    const accepted = (text: string) =>
      parseQuickAddInputSchema.safeParse({ text }).success;

    expect(accepted(`${items(20)}, chia 2`)).toBe(true);
    expect(accepted(`${items(20)}, chia 2 người`)).toBe(true);
    expect(accepted(`${items(20)}, chia đôi`)).toBe(false);
  });

  it('rejects another key', () => {
    expect(
      parseQuickAddInputSchema.safeParse({ text: 'cf 1k', workspaceId: CASH })
        .success,
    ).toBe(false);
  });
});

describe('quickAddParseSchema', () => {
  const parse = {
    id: id(99),
    items: [{ text: 'lẩu 420k chia 4', parsed: hotpot }],
    provider: null,
    attempts: [
      {
        id: id(7),
        name: 'Claude',
        outcome: 'http_error' as const,
        httpStatus: 500,
      },
    ],
  };

  it.each([null, { id: id(7), name: 'Claude' }])(
    'sends a parse with a question and reads it back, read by %j',
    (provider) => {
      const sent = { ...parse, provider };

      expect(
        quickAddParseSchema.parse(z.encode(quickAddParseSchema, sent)),
      ).toEqual(sent);
    },
  );

  it.each(['provider', 'attempts'] as const)(
    'refuses a parse without %s, which says what was asked',
    (field) => {
      const sent: Record<string, unknown> = z.encode(
        quickAddParseSchema,
        parse,
      );
      delete sent[field];

      expect(quickAddParseSchema.safeParse(sent).success).toBe(false);
    },
  );

  it('sends nothing of an attempt but its profile and how it ended', () => {
    const [attempt] = parse.attempts;
    const sent = z.encode(quickAddParseSchema, {
      ...parse,
      // What a profile holds besides, as a mistake would pass it on.
      attempts: [{ ...attempt!, apiKeyEnc: 'secret', latencyMs: 5 } as never],
    });

    expect(quickAddParseSchema.parse(sent).attempts).toEqual(parse.attempts);
  });
});

describe('canKeepItems', () => {
  const question = hotpot.question!;
  const [first, second] = question.options as [
    (typeof question.options)[number],
    (typeof question.options)[number],
  ];
  const asking = (changes: Partial<typeof question>): ParsedTx => ({
    ...hotpot,
    question: { ...question, ...changes },
  });

  it('keeps ordinary items, with and without a question', () => {
    expect(canKeepItems([coffee, hotpot, { ...coffee, merchant: null }])).toBe(
      true,
    );
    // A whole surrogate pair is one character.
    expect(canKeepItems([{ ...coffee, merchant: 'cf \u{1F375}' }])).toBe(true);
  });

  it.each(['a\0b', 'a\ud800', '\udc00b'])(
    'refuses %j in any text of an item',
    (bad) => {
      const places: ParsedTx[] = [
        { ...coffee, merchant: bad },
        asking({ text: bad }),
        asking({ options: [{ ...first, label: bad }, second] }),
        asking({
          options: [first, { ...second, values: { merchant: bad } }],
        }),
      ];

      for (const item of places) {
        expect(canKeepItems([coffee, item])).toBe(false);
      }
    },
  );
});

describe('parseItemsWithRules', () => {
  it('gives the text of each item and the words a rule has to keep', () => {
    expect(
      parseItemsWithRules('  Trà  Đá 5k tiền mặt, 35k', context).map(
        ({ text, pattern }) => [text, pattern],
      ),
    ).toEqual([
      ['Trà  Đá 5k tiền mặt', 'trà đá'],
      ['35k', null],
    ]);
  });

  it('keeps words that are too long to be a title, and they match', () => {
    const words = 'a'.repeat(101);

    expect(parseItemsWithRules(`${words} 35k`, context)).toMatchObject([
      { pattern: words, parsed: { merchant: null, categoryId: null } },
    ]);
    expect(
      parseWithRules(`${words} 35k`, {
        ...context,
        merchantRules: [{ pattern: words, categoryId: FOOD, walletId: null }],
      }),
    ).toMatchObject([{ categoryId: FOOD, confidence: 1 }]);
  });
});

describe('savedItemSchema', () => {
  const wire = {
    ...base,
    amount: '35000',
    title: 'cf',
    split: null,
  };

  it('keeps an edited amount on a split, as a manual transaction does', () => {
    const item = {
      ...wire,
      amount: '100000',
      split: { totalAmount: '420000', peopleCount: 4 },
    };

    expect(z.encode(savedItemSchema, savedItemSchema.parse(item))).toEqual(
      item,
    );
  });

  it('turns a blank title into null', () => {
    expect(savedItemSchema.parse({ ...wire, title: '  ' }).title).toBeNull();
  });

  it('keeps ids in lowercase', () => {
    const item = savedItemSchema.parse({
      ...wire,
      categoryId: FOOD.toUpperCase(),
      walletId: CASH.toUpperCase(),
    });

    expect(item).toMatchObject({ categoryId: FOOD, walletId: CASH });
  });

  const split = { totalAmount: '420000', peopleCount: 4 };

  it.each<[string, object, string]>([
    ['a split on an income', { kind: 'income', split }, 'split'],
    [
      'a total under the amount',
      { split: { ...split, totalAmount: '34999' } },
      'split.totalAmount',
    ],
    [
      'one person',
      { split: { ...split, peopleCount: 1 } },
      'split.peopleCount',
    ],
    ['a transfer', { kind: 'transfer' }, 'kind'],
    ['no amount', { amount: null }, 'amount'],
    ['no category', { categoryId: null }, 'categoryId'],
    ['no wallet', { walletId: null }, 'walletId'],
    [
      'an instant as the date',
      { occurredAt: '2026-11-28T00:00:00Z' },
      'occurredAt',
    ],
    ['the year 0000', { occurredAt: '0000-01-01' }, 'occurredAt'],
    ['a long title', { title: 'a'.repeat(101) }, 'title'],
    ['a NUL in the title', { title: 'c\u0000f' }, 'title'],
    [
      'a share sent by the client',
      { split: { ...split, myShare: '1' } },
      'split',
    ],
  ])('rejects %s', (_case, override, path) => {
    expect(
      issuePaths(savedItemSchema.safeParse({ ...wire, ...override })),
    ).toContain(path);
  });

  it.each<object>([
    { split: undefined },
    { split: {} },
    { split: { totalAmount: 'x', peopleCount: 0 } },
    { amount: 'x', split },
    { amount: undefined, split },
  ])('rejects %j without throwing', (override) => {
    expect(savedItemSchema.safeParse({ ...wire, ...override }).success).toBe(
      false,
    );
  });
});

describe('saveQuickAddInputSchema', () => {
  it('learns unless told not to', () => {
    expect(saveQuickAddInputSchema.parse({ items: [wireCoffee] }).learn).toBe(
      true,
    );
    expect(
      saveQuickAddInputSchema.parse({ learn: false, items: [wireCoffee] })
        .learn,
    ).toBe(false);
  });

  it.each<[string, unknown[], string]>([
    ['no item', [], 'items'],
    [
      '21 items',
      Array.from({ length: 21 }, (_value, index) => ({ ...wireCoffee, index })),
      'items',
    ],
    ['an index twice', [wireCoffee, wireCoffee], 'items.1.index'],
    ['an index of 20', [{ ...wireCoffee, index: 20 }], 'items.0.index'],
    ['an option of 4', [{ ...wireCoffee, option: 4 }], 'items.0.option'],
    [
      'an item without a category',
      [{ ...wireCoffee, categoryId: null }],
      'items.0.categoryId',
    ],
  ])('rejects %s', (_case, items, path) => {
    expect(issuePaths(saveQuickAddInputSchema.safeParse({ items }))).toContain(
      path,
    );
  });
});

describe('baselineOf', () => {
  it('is the result of an item without a question', () => {
    expect(baselineOf(coffee, null)).toEqual(coffee);
    expect(baselineOf(coffee, 0)).toBeNull();
  });

  it('applies the chosen option', () => {
    expect(baselineOf(hotpot, 0)).toMatchObject({
      amount: 105000n,
      split: { totalAmount: 420000n, peopleCount: 4 },
      question: null,
    });
    expect(baselineOf(hotpot, 1)).toMatchObject({
      amount: 420000n,
      split: null,
      question: null,
    });
  });

  it.each([null, 2, 3])('is null for option %j of a question', (option) => {
    expect(baselineOf(hotpot, option)).toBeNull();
  });
});

describe('compareWithBaseline', () => {
  it.each<[string, Partial<SaveQuickAddItem>, boolean, boolean]>([
    ['kind', { kind: 'income' }, false, false],
    ['amount', { amount: 35001n }, false, false],
    ['category', { categoryId: id(12) }, true, false],
    ['wallet', { walletId: MOMO }, false, true],
    ['date', { occurredAt: '2026-11-27' }, false, false],
    ['split', { split: { totalAmount: 70000n, peopleCount: 2 } }, false, false],
  ])('sees a changed %s', (_field, override, category, wallet) => {
    expect(
      compareWithBaseline({ ...savedCoffee, ...override }, coffee),
    ).toEqual({ category, wallet, corrected: true });
  });

  it.each([{ totalAmount: 440000n }, { peopleCount: 5 }])(
    'sees a split changed to %o',
    (change) => {
      const split = { totalAmount: 420000n, peopleCount: 4, ...change };

      expect(
        compareWithBaseline({ ...savedShare, split }, baselineOf(hotpot, 0)!)
          .corrected,
      ).toBe(true);
    },
  );

  it('counts a field that the parse left empty as changed', () => {
    const empty = { ...coffee, categoryId: null, walletId: null };

    expect(compareWithBaseline(savedCoffee, empty)).toEqual({
      category: true,
      wallet: true,
      corrected: true,
    });
  });

  it('does not take an id in capitals as a change', () => {
    const capitals = {
      ...coffee,
      categoryId: FOOD.toUpperCase(),
      walletId: CASH.toUpperCase(),
    };

    expect(compareWithBaseline(savedCoffee, capitals).corrected).toBe(false);
  });
});

describe('isCorrectOnFirstTry', () => {
  it('counts a chosen option as no edit', () => {
    expect(isCorrectOnFirstTry(parsed, [savedCoffee, savedShare])).toBe(true);
    expect(
      isCorrectOnFirstTry(parsed, [
        savedCoffee,
        { ...savedShare, option: 1, amount: 420000n, split: null },
      ]),
    ).toBe(true);
  });

  it('counts a field changed after choosing as an edit', () => {
    expect(
      isCorrectOnFirstTry(parsed, [
        savedCoffee,
        { ...savedShare, amount: 100000n },
      ]),
    ).toBe(false);
  });

  it('does not count a changed title as an edit', () => {
    expect(
      isCorrectOnFirstTry(parsed, [
        { ...savedCoffee, title: 'Cà phê sáng' },
        { ...savedShare, title: null },
      ]),
    ).toBe(true);
  });

  it('counts an item left out as a removal', () => {
    expect(isCorrectOnFirstTry(parsed, [savedCoffee])).toBe(false);
  });

  it('does not accept an item that is not in the parse', () => {
    expect(
      isCorrectOnFirstTry(parsed, [savedCoffee, { ...savedShare, index: 2 }]),
    ).toBe(false);
  });
});
