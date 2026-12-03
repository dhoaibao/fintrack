import {
  walletColorSchema,
  walletTypeSchema,
  type WalletColor,
  type WalletType,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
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
    /** Null takes the color of the type. */
    color: text('color').$type<WalletColor>(),
    last4: text('last4'),
    includeInNetWorth: boolean('include_in_net_worth').notNull().default(true),
    /**
     * The place among the wallets of the workspace. Wallets never ordered keep
     * 0 and list by age.
     */
    sortOrder: integer('sort_order').notNull().default(0),
    /** Set while the wallet is archived (ADR-066). */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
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
    check(
      'wallets_color_check',
      isOneOf(table.color, walletColorSchema.options),
    ),
    check('wallets_last4_check', sql`${table.last4} ~ '^[0-9]{4}$'`),
    check(
      'wallets_cash_last4_check',
      sql`${table.type} <> 'cash' or ${table.last4} is null`,
    ),
  ],
);
