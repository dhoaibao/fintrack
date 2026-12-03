import { transactionKindSchema, type TransactionKind } from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { aiParses } from '../ai/ai.schema.js';
import { categories } from '../category/category.schema.js';
import { isOneOf, isWithinMaxAmount, timestamps } from '../database/columns.js';
import { wallets } from '../wallet/wallet.schema.js';
import { workspaces } from '../workspace/workspace.schema.js';
import { recurringRules } from './recurring-rule.schema.js';

export const transactionSources = [
  'manual',
  'quick_add',
  'recurring',
  'transfer',
] as const;
export type TransactionSource = (typeof transactionSources)[number];

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    kind: text('kind').$type<TransactionKind>().notNull(),
    amount: bigint('amount', { mode: 'bigint' }).notNull(),
    walletId: uuid('wallet_id').notNull(),
    toWalletId: uuid('to_wallet_id'),
    categoryId: uuid('category_id'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    title: text('title'),
    note: text('note'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    source: text('source')
      .$type<TransactionSource>()
      .notNull()
      .default('manual'),
    /** The quick-add parse that a `quick_add` transaction came from. */
    aiParseId: uuid('ai_parse_id'),
    /** Deleted by the undo of its whole parse, and not to be restored. */
    removedByParseUndo: boolean('removed_by_parse_undo')
      .notNull()
      .default(false),
    /** The rule that a `recurring` transaction came from, and its due date. */
    recurringRuleId: uuid('recurring_rule_id'),
    recurringOn: date('recurring_on', { mode: 'string' }),
    ...timestamps(),
  },
  (table) => [
    unique('transactions_workspace_id_id_unique').on(
      table.workspaceId,
      table.id,
    ),
    // Composite foreign keys keep wallet, target wallet, and category in the same workspace.
    foreignKey({
      name: 'transactions_wallet_fk',
      columns: [table.workspaceId, table.walletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    foreignKey({
      name: 'transactions_to_wallet_fk',
      columns: [table.workspaceId, table.toWalletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    foreignKey({
      name: 'transactions_category_fk',
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }),
    foreignKey({
      name: 'transactions_ai_parse_fk',
      columns: [table.workspaceId, table.aiParseId],
      foreignColumns: [aiParses.workspaceId, aiParses.id],
    }),
    foreignKey({
      name: 'transactions_recurring_rule_fk',
      columns: [table.workspaceId, table.recurringRuleId],
      foreignColumns: [recurringRules.workspaceId, recurringRules.id],
    }),
    // One transaction for a rule and a date, deleted ones included, so that a
    // deleted one is never created again. Rows with no rule do not collide.
    unique('transactions_workspace_recurring_unique').on(
      table.workspaceId,
      table.recurringRuleId,
      table.recurringOn,
    ),
    index('transactions_workspace_ai_parse_idx').on(
      table.workspaceId,
      table.aiParseId,
    ),
    index('transactions_workspace_wallet_occurred_idx').on(
      table.workspaceId,
      table.walletId,
      table.occurredAt,
    ),
    index('transactions_workspace_occurred_idx').on(
      table.workspaceId,
      table.occurredAt,
    ),
    check(
      'transactions_kind_check',
      isOneOf(table.kind, transactionKindSchema.options),
    ),
    check(
      'transactions_source_check',
      isOneOf(table.source, transactionSources),
    ),
    check(
      'transactions_source_parse_check',
      sql`(${table.source} = 'quick_add') = (${table.aiParseId} is not null)`,
    ),
    check(
      'transactions_source_recurring_check',
      sql`(${table.source} = 'recurring') = (${table.recurringRuleId} is not null)`,
    ),
    check(
      'transactions_recurring_date_check',
      sql`(${table.recurringRuleId} is null) = (${table.recurringOn} is null)`,
    ),
    check(
      'transactions_parse_undo_check',
      sql`not ${table.removedByParseUndo} or (${table.source} = 'quick_add' and ${table.deletedAt} is not null)`,
    ),
    check('transactions_amount_check', sql`${table.amount} > 0`),
    check('transactions_amount_max_check', isWithinMaxAmount(table.amount)),
    check(
      'transactions_kind_shape_check',
      sql`((${table.kind} = 'transfer' and ${table.toWalletId} is not null and ${table.toWalletId} <> ${table.walletId} and ${table.categoryId} is null) or (${table.kind} in ('expense', 'income') and ${table.toWalletId} is null and ${table.categoryId} is not null) or (${table.kind} in ('adjustment_in', 'adjustment_out') and ${table.toWalletId} is null and ${table.categoryId} is null))`,
    ),
  ],
);

export const transactionSplits = pgTable(
  'transaction_splits',
  {
    transactionId: uuid('transaction_id').primaryKey(),
    workspaceId: uuid('workspace_id').notNull(),
    totalAmount: bigint('total_amount', { mode: 'bigint' }).notNull(),
    peopleCount: smallint('people_count').notNull(),
    myShare: bigint('my_share', { mode: 'bigint' }).notNull(),
    ...timestamps(),
  },
  (table) => [
    foreignKey({
      name: 'transaction_splits_transaction_fk',
      columns: [table.workspaceId, table.transactionId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }).onDelete('cascade'),
    check(
      'transaction_splits_people_count_check',
      sql`${table.peopleCount} between 2 and 100`,
    ),
    check(
      'transaction_splits_amounts_check',
      sql`${table.myShare} > 0 and ${table.totalAmount} >= ${table.myShare}`,
    ),
    // Also caps my_share, which the check above keeps at or below the total.
    check(
      'transaction_splits_total_amount_max_check',
      isWithinMaxAmount(table.totalAmount),
    ),
  ],
);
