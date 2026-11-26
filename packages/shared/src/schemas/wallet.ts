import { z } from 'zod';
import {
  idSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
  vndSignedSchema,
} from './common.js';

export const walletTypeSchema = z.enum(['cash', 'bank', 'ewallet', 'credit']);

const walletNameSchema = z.string().trim().min(1).max(100);

export const walletSchema = z.object({
  id: idSchema,
  type: walletTypeSchema,
  name: walletNameSchema,
  openingBalance: vndNonNegativeSchema,
  creditLimit: vndAmountSchema.nullable(),
  balance: vndSignedSchema,
});

export const createWalletInputSchema = z
  .strictObject({
    type: walletTypeSchema,
    name: walletNameSchema,
    openingBalance: vndNonNegativeSchema,
    creditLimit: vndAmountSchema.optional(),
  })
  .refine(
    (wallet) => wallet.creditLimit === undefined || wallet.type === 'credit',
    {
      path: ['creditLimit'],
      message: 'creditLimit is only allowed on a credit wallet',
    },
  );

export type WalletType = z.output<typeof walletTypeSchema>;
export type Wallet = z.output<typeof walletSchema>;
export type WalletWire = z.input<typeof walletSchema>;
export type CreateWalletInput = z.output<typeof createWalletInputSchema>;
export type CreateWalletInputWire = z.input<typeof createWalletInputSchema>;
