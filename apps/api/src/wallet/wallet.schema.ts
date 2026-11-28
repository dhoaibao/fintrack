import { walletTypeSchema, type WalletType } from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { isOneOf, isWithinMaxAmount, timestamps } from '../database/columns.js';
import { workspaces } from '../workspace/workspace.schema.js';

export const wallets = pgTable(
  'wallets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    type: text('type').$type<WalletType>().notNull(),
    name: text('name').notNull(),
    openingBalance: bigint('opening_balance', { mode: 'bigint' }).notNull(),
    creditLimit: bigint('credit_limit', { mode: 'bigint' }),
    ...timestamps(),
  },
  (table) => [
    // The target of composite foreign keys that must stay in one workspace.
    unique('wallets_workspace_id_id_unique').on(table.workspaceId, table.id),
    check('wallets_type_check', isOneOf(table.type, walletTypeSchema.options)),
    check('wallets_opening_balance_check', sql`${table.openingBalance} >= 0`),
    check(
      'wallets_credit_limit_check',
      sql`${table.creditLimit} is null or (${table.type} = 'credit' and ${table.creditLimit} > 0)`,
    ),
    check(
      'wallets_opening_balance_max_check',
      isWithinMaxAmount(table.openingBalance),
    ),
    // A null limit passes, as a check does on null.
    check(
      'wallets_credit_limit_max_check',
      isWithinMaxAmount(table.creditLimit),
    ),
  ],
);
