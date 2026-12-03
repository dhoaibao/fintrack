import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  createTransactionInputSchema,
  isAdjustment,
  transactionFilterSchema,
  transactionListSchema,
  transactionSchema,
  updateTransactionInputSchema,
} from './transaction.js';

const WALLET = '3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f';
const OTHER_WALLET = '9a1d7c30-2f4b-4e8d-a1c5-7b6e5d4c3b2a';
const CATEGORY = '5c2e9b14-8d3a-4f76-b0e2-1a9c8d7e6f50';

const common = {
  amount: '105000',
  walletId: WALLET,
  occurredAt: '2026-11-26T19:30:00+07:00',
};
const expense = { kind: 'expense', ...common, categoryId: CATEGORY };
const income = { kind: 'income', ...common, categoryId: CATEGORY };
const transfer = { kind: 'transfer', ...common, toWalletId: OTHER_WALLET };
const split = { totalAmount: '420000', peopleCount: 4 };

const accepts = (value: unknown) =>
  createTransactionInputSchema.safeParse(value).success;

describe('createTransactionInputSchema', () => {
  it('decodes a split expense', () => {
    expect(
      createTransactionInputSchema.parse({ ...expense, split }),
    ).toMatchObject({
      amount: 105_000n,
      split: { totalAmount: 420_000n, peopleCount: 4 },
    });
  });

  it.each([
    expense,
    {
      ...expense,
      title: 'Lẩu Manwah',
      split,
      note: 'lẩu với team 420k chia 4',
    },
    income,
    transfer,
  ])('encodes $kind back to the same wire value', (wire) => {
    const input = createTransactionInputSchema.parse(wire);

    expect(z.encode(createTransactionInputSchema, input)).toEqual(wire);
  });

  it.each(['adjustment_in', 'adjustment_out'] as const)(
    'takes no %s, which only the edit of a wallet records',
    (kind) => {
      expect(accepts({ kind, ...common })).toBe(false);
      expect(isAdjustment(kind)).toBe(true);
      expect(transactionFilterSchema.safeParse({ kind }).success).toBe(true);
    },
  );

  it('trims title on input and rejects blank or overlong titles at path title', () => {
    const parsed = createTransactionInputSchema.parse({
      ...expense,
      title: '  Cà phê sáng  ',
    });
    expect(parsed.title).toBe('Cà phê sáng');

    for (const badTitle of ['', '   ', 'a'.repeat(101)]) {
      const result = createTransactionInputSchema.safeParse({
        ...expense,
        title: badTitle,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(['title']);
      }
    }
  });

  it.each([
    { totalAmount: '105000', peopleCount: 2 },
    { totalAmount: '420000', peopleCount: 100 },
  ])('accepts the split %j', (value) => {
    expect(accepts({ ...expense, split: value })).toBe(true);
  });

  it.each([
    { totalAmount: '104999', peopleCount: 4 },
    { totalAmount: '420000', peopleCount: 1 },
    { totalAmount: '420000', peopleCount: 101 },
    { totalAmount: '420000', peopleCount: 2.5 },
    { totalAmount: '420000', peopleCount: '4' },
    { totalAmount: 420000, peopleCount: 4 },
    { totalAmount: '420000' },
    { totalAmount: '420000', peopleCount: 4, myShare: '105000' },
  ])('rejects the split %j', (value) => {
    expect(accepts({ ...expense, split: value })).toBe(false);
  });

  it('reports a bad amount next to a split without throwing', () => {
    expect(accepts({ ...expense, amount: 'abc', split })).toBe(false);
  });

  it.each([
    ['an expense without a category', { ...expense, categoryId: undefined }],
    ['an expense with a target wallet', { ...expense, toWalletId: WALLET }],
    ['income without a category', { ...income, categoryId: undefined }],
    ['income with a split', { ...income, split }],
    ['a transfer without a target', { ...transfer, toWalletId: undefined }],
    ['a transfer to the same wallet', { ...transfer, toWalletId: WALLET }],
    [
      'a transfer to the same wallet in upper case',
      { ...transfer, toWalletId: WALLET.toUpperCase() },
    ],
    ['a transfer with a category', { ...transfer, categoryId: CATEGORY }],
    ['a transfer with a split', { ...transfer, split }],
    ['an unknown kind', { ...expense, kind: 'refund' }],
    ['a zero amount', { ...expense, amount: '0' }],
    ['a negative amount', { ...expense, amount: '-105000' }],
    ['a numeric amount', { ...expense, amount: 105000 }],
    ['a time without an offset', { ...expense, occurredAt: '2026-11-26' }],
    ['a note over 500 characters', { ...expense, note: 'a'.repeat(501) }],
  ])('rejects %s', (_case, value) => {
    expect(accepts(value)).toBe(false);
  });

  it.each([expense, income, transfer])(
    'rejects workspaceId, id, and unknown keys on $kind',
    (value) => {
      for (const key of ['workspaceId', 'id', 'anything']) {
        for (const schema of [
          createTransactionInputSchema,
          updateTransactionInputSchema,
        ]) {
          expect(schema.safeParse({ ...value, [key]: WALLET }).success).toBe(
            false,
          );
        }
      }
    },
  );
});

describe('transactionSchema', () => {
  const wire = {
    id: CATEGORY,
    kind: 'expense',
    amount: '105000',
    walletId: WALLET,
    toWalletId: null,
    categoryId: CATEGORY,
    occurredAt: '2026-11-26T12:30:00.000Z',
    title: 'Lẩu Manwah',
    note: null,
    split: { totalAmount: '420000', peopleCount: 4, myShare: '105000' },
    source: 'manual',
  };

  it('round-trips a transaction', () => {
    const transaction = transactionSchema.parse(wire);

    expect(transaction.split?.myShare).toBe(105_000n);
    expect(z.encode(transactionSchema, transaction)).toEqual(wire);
  });

  it('strips the workspace id', () => {
    expect(
      transactionSchema.parse({ ...wire, workspaceId: WALLET }),
    ).not.toHaveProperty('workspaceId');
  });
});

describe('transactionFilterSchema', () => {
  it.each([
    {},
    { kind: 'transfer', walletId: WALLET, categoryId: CATEGORY },
    { from: '2026-11-01' },
    { to: '2026-11-30' },
    { from: '2026-11-26', to: '2026-11-26' },
  ])('accepts %j', (filter) => {
    expect(transactionFilterSchema.parse(filter)).toEqual(filter);
  });

  it.each([
    { from: '2026-11-30', to: '2026-11-01' },
    { from: '01/11/2026' },
    { kind: 'all' },
    { workspaceId: WALLET },
    { anything: '1' },
  ])('rejects %j', (filter) => {
    expect(transactionFilterSchema.safeParse(filter).success).toBe(false);
  });
});

describe('transactionListSchema', () => {
  it('encodes day totals including zero totals to canonical digit strings', () => {
    const encoded = z.encode(transactionListSchema, {
      days: [
        {
          date: '2026-11-26',
          income: 0n,
          expense: 35_000n,
          transactions: [
            {
              id: CATEGORY,
              kind: 'expense',
              amount: 35_000n,
              walletId: WALLET,
              toWalletId: null,
              categoryId: CATEGORY,
              occurredAt: '2026-11-26T08:15:00.000Z',
              title: null,
              note: 'Cà phê',
              split: null,
              source: 'manual',
            },
          ],
        },
      ],
    });

    expect(encoded.days[0]).toMatchObject({
      date: '2026-11-26',
      income: '0',
      expense: '35000',
    });
    expect(encoded.days[0]!.transactions[0]!.amount).toBe('35000');
  });

  it('rejects numeric money fields on decode', () => {
    expect(
      transactionListSchema.safeParse({
        days: [
          { date: '2026-11-26', income: 0, expense: '0', transactions: [] },
        ],
      }).success,
    ).toBe(false);
  });
});
