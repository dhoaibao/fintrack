import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { gettingStartedSchema, overviewSchema } from './overview.js';

const WALLET = '3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f';
const CATEGORY = '5c2e9b14-8d3a-4f76-b0e2-1a9c8d7e6f50';

describe('overviewSchema', () => {
  it('encodes negative totalAssets and zero monthly totals as canonical strings', () => {
    const encoded = z.encode(overviewSchema, {
      totalAssets: -50_000n,
      monthIncome: 0n,
      monthExpense: 50_000n,
      todayTransactions: [
        {
          id: CATEGORY,
          kind: 'expense',
          amount: 50_000n,
          walletId: WALLET,
          toWalletId: null,
          categoryId: CATEGORY,
          occurredAt: '2026-11-26T08:15:00.000Z',
          title: null,
          note: null,
          split: null,
          source: 'manual',
        },
      ],
    });

    expect(encoded).toMatchObject({
      totalAssets: '-50000',
      monthIncome: '0',
      monthExpense: '50000',
    });
    expect(encoded.todayTransactions[0]!.amount).toBe('50000');
  });

  it('rejects JSON numbers when decoding', () => {
    expect(
      overviewSchema.safeParse({
        totalAssets: -50000,
        monthIncome: '0',
        monthExpense: '0',
        todayTransactions: [],
      }).success,
    ).toBe(false);
  });
});

describe('gettingStartedSchema', () => {
  it('carries whether the workspace has a transaction, and nothing else', () => {
    expect(z.encode(gettingStartedSchema, { transaction: true })).toEqual({
      transaction: true,
    });
    expect(gettingStartedSchema.parse({ transaction: false })).toEqual({
      transaction: false,
    });
    expect(gettingStartedSchema.safeParse({}).success).toBe(false);
    expect(gettingStartedSchema.safeParse({ transaction: 'yes' }).success).toBe(
      false,
    );
  });
});
