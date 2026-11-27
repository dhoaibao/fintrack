import { z } from 'zod';
import { vndNonNegativeSchema, vndSignedSchema } from './common.js';
import { transactionSchema } from './transaction.js';

export const overviewSchema = z.object({
  totalAssets: vndSignedSchema,
  monthIncome: vndNonNegativeSchema,
  monthExpense: vndNonNegativeSchema,
  todayTransactions: z.array(transactionSchema),
});

export type Overview = z.output<typeof overviewSchema>;
export type OverviewWire = z.input<typeof overviewSchema>;
