import { z } from 'zod';
import {
  idSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
  vndSignedTotalSchema,
} from './common.js';

export const walletTypeSchema = z.enum(['cash', 'bank', 'ewallet', 'credit']);

const walletNameSchema = z.string().trim().min(1).max(100);

// Quick add splits its input on these, which would cut such a name in two and
// could leave the name of another wallet. Names stored before may have them.
export const newWalletNameSchema = walletNameSchema.regex(
  /^[^,\r\n]*$/,
  'a wallet name cannot hold a comma or a line break',
);

export const walletSchema = z.object({
  id: idSchema,
  type: walletTypeSchema,
  name: walletNameSchema,
  openingBalance: vndNonNegativeSchema,
  creditLimit: vndAmountSchema.nullable(),
  balance: vndSignedTotalSchema,
});

export const createWalletInputSchema = z
  .strictObject({
    type: walletTypeSchema,
    name: newWalletNameSchema,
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
