import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MAX_VND_AMOUNT } from '../money.js';
import {
  createWalletInputSchema,
  reorderWalletsInputSchema,
  updateWalletInputSchema,
  walletArchiveInputSchema,
  walletSchema,
} from './wallet.js';

const input = { type: 'cash', name: 'Tiền mặt', openingBalance: '0' };

describe('createWalletInputSchema', () => {
  it('decodes money and trims the name', () => {
    expect(
      createWalletInputSchema.parse({
        ...input,
        name: '  Momo  ',
        openingBalance: '500000',
      }),
    ).toEqual({ type: 'cash', name: 'Momo', openingBalance: 500_000n });
  });

  it('accepts a credit limit on a credit wallet', () => {
    const wallet = createWalletInputSchema.parse({
      ...input,
      type: 'credit',
      creditLimit: '20000000',
    });

    expect(wallet.creditLimit).toBe(20_000_000n);
    expect(z.encode(createWalletInputSchema, wallet).creditLimit).toBe(
      '20000000',
    );
  });

  it.each(['cash', 'bank', 'ewallet'])(
    'rejects a credit limit on a %s wallet',
    (type) => {
      const result = createWalletInputSchema.safeParse({
        ...input,
        type,
        creditLimit: '1000',
      });

      expect(result.error?.issues[0]?.path).toEqual(['creditLimit']);
    },
  );

  it.each(['workspaceId', 'id', 'balance', 'anything'])(
    'rejects the key %s',
    (key) => {
      expect(
        createWalletInputSchema.safeParse({ ...input, [key]: 'x' }).success,
      ).toBe(false);
    },
  );

  it.each(['MoMo, chi tiêu', 'Quỹ 1,5', 'Ví\nphụ', 'Ví\r\nphụ', 'Ví\rphụ'])(
    'rejects the name %j, which quick add would cut',
    (name) => {
      const result = createWalletInputSchema.safeParse({ ...input, name });

      expect(result.error?.issues[0]?.path).toEqual(['name']);
    },
  );

  it.each([
    { openingBalance: '-1' },
    { openingBalance: 0 },
    { type: 'crypto' },
    { name: '   ' },
    { name: 'a'.repeat(101) },
    { type: 'credit', creditLimit: '0' },
  ])('rejects %j', (override) => {
    expect(
      createWalletInputSchema.safeParse({ ...input, ...override }).success,
    ).toBe(false);
  });
});

describe('walletSchema', () => {
  const wire = {
    id: '3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f',
    type: 'credit',
    name: 'Thẻ tín dụng',
    openingBalance: '0',
    creditLimit: '20000000',
    balance: '-105000',
    color: 'sky',
    last4: '0931',
    includeInNetWorth: false,
    archivedAt: '2026-12-04T03:00:00.000Z',
  };

  it('round-trips a wallet with a negative balance', () => {
    const wallet = walletSchema.parse(wire);

    expect(wallet.balance).toBe(-105_000n);
    expect(z.encode(walletSchema, wallet)).toEqual(wire);
  });

  it('round-trips a balance past the cap of one entry', () => {
    const past = (MAX_VND_AMOUNT + 1n).toString();
    const wallet = walletSchema.parse({ ...wire, balance: past });

    expect(wallet.balance).toBe(MAX_VND_AMOUNT + 1n);
    expect(z.encode(walletSchema, wallet).balance).toBe(past);
    expect(
      z.encode(walletSchema, { ...wallet, balance: -MAX_VND_AMOUNT - 1n })
        .balance,
    ).toBe(`-${past}`);
  });

  it('still returns a stored name with a comma', () => {
    const stored = { ...wire, name: 'MoMo, chi tiêu' };

    expect(z.encode(walletSchema, walletSchema.parse(stored))).toEqual(stored);
  });

  it('strips the workspace id', () => {
    expect(
      walletSchema.parse({ ...wire, workspaceId: wire.id }),
    ).not.toHaveProperty('workspaceId');
  });
});

describe('wallet fields of a user’s own', () => {
  const stored = {
    id: '3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f',
    type: 'bank',
    name: 'Techcombank',
    openingBalance: '0',
    creditLimit: null,
    balance: '0',
  };

  it('reads a wallet without them as uncolored, without digits, and counted', () => {
    expect(walletSchema.parse(stored)).toMatchObject({
      color: null,
      last4: null,
      includeInNetWorth: true,
    });
  });

  it('takes a savings wallet with a color and digits', () => {
    expect(
      createWalletInputSchema.parse({
        ...input,
        type: 'savings',
        color: 'sky',
        last4: '0931',
        includeInNetWorth: false,
      }),
    ).toMatchObject({ color: 'sky', last4: '0931', includeInNetWorth: false });
  });

  it.each([
    { color: 'red' },
    { type: 'bank', last4: '931' },
    { type: 'bank', last4: '09311' },
    { type: 'bank', last4: '09a1' },
    { type: 'cash', last4: '0931' },
  ])('refuses to create with %j', (override) => {
    expect(
      createWalletInputSchema.safeParse({ ...input, ...override }).success,
    ).toBe(false);
  });

  it('edits only what is sent, and never the balances or a credit type', () => {
    expect(updateWalletInputSchema.parse({ name: ' Ví ' })).toEqual({
      name: 'Ví',
    });
    for (const body of [
      {},
      { openingBalance: '1' },
      { creditLimit: '1' },
      { type: 'credit' },
      { name: 'a,b' },
      { type: 'cash', last4: '0931' },
    ]) {
      expect(updateWalletInputSchema.safeParse(body).success).toBe(false);
    }
  });

  it('reads a wallet without an archive date as active', () => {
    expect(walletSchema.parse({ ...stored }).archivedAt).toBeNull();
  });

  it('takes the two counts of an archive, and no other field', () => {
    expect(walletArchiveInputSchema.parse({ rules: 0, goals: 2 })).toEqual({
      rules: 0,
      goals: 2,
    });
    for (const body of [
      {},
      { rules: 1 },
      { rules: -1, goals: 0 },
      { rules: 1.5, goals: 0 },
      { rules: 0, goals: 0, wallet: stored.id },
    ]) {
      expect(walletArchiveInputSchema.safeParse(body).success).toBe(false);
    }
  });

  it('takes a wanted balance from 0 to the largest amount', () => {
    expect(updateWalletInputSchema.parse({ balance: '0' }).balance).toBe(0n);
    expect(
      updateWalletInputSchema.parse({ balance: MAX_VND_AMOUNT.toString() })
        .balance,
    ).toBe(MAX_VND_AMOUNT);
    for (const balance of ['-1', '1.5', (MAX_VND_AMOUNT + 1n).toString()]) {
      expect(updateWalletInputSchema.safeParse({ balance }).success).toBe(
        false,
      );
    }
  });

  it('refuses an order that repeats a wallet', () => {
    const id = stored.id;
    expect(reorderWalletsInputSchema.safeParse({ ids: [id] }).success).toBe(
      true,
    );
    for (const ids of [[], [id, id.toUpperCase()]]) {
      expect(reorderWalletsInputSchema.safeParse({ ids }).success).toBe(false);
    }
  });
});
