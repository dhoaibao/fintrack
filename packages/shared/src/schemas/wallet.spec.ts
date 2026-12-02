import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MAX_VND_AMOUNT } from '../money.js';
import { createWalletInputSchema, walletSchema } from './wallet.js';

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
