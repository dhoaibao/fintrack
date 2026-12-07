import {
  debtIconSchema,
  debtKindSchema,
  debtStrategySchema,
  type DebtIcon,
  type DebtKind,
  type DebtStrategy,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { isOneOf, isWithinMaxAmount, timestamps } from '../database/columns.js';
import { transactions } from '../transaction/transaction.schema.js';
import { wallets } from '../wallet/wallet.schema.js';
import { workspaces } from '../workspace/workspace.schema.js';

/**
 * Debts (ADR-037). What is owed is worked out on each read, from `owed_base` and
 * the ledger, so no column holds a running balance.
 */
export const debts = pgTable(
  'debts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    kind: text('kind').$type<DebtKind>().notNull(),
    name: text('name').notNull(),
    icon: text('icon').$type<DebtIcon>().notNull(),
    lender: text('lender'),
    /** What a loan started at. */
    principal: bigint('principal', { mode: 'bigint' }),
    /**
     * A starting figure, signed: what was stated as owed, plus the card wallet's
     * balance or the loan's payments at that moment.
     */
    owedBase: bigint('owed_base', { mode: 'bigint' }).notNull(),
    aprBps: smallint('apr_bps').notNull(),
    minPayment: bigint('min_payment', { mode: 'bigint' }),
    /**
     * What the debt's payments added up to when its schedule was last saved
     * (ADR-074). Progress through the schedule is the payments now less this.
     * It is not a balance.
     */
    schedulePaidBase: bigint('schedule_paid_base', { mode: 'bigint' })
      .notNull()
      // A SQL default: drizzle-kit cannot write a bigint literal into its snapshot.
      .default(sql`0`),
    statementDay: smallint('statement_day'),
    dueDay: smallint('due_day'),
    /** The credit wallet of a card. */
    walletId: uuid('wallet_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    unique('debts_workspace_id_id_unique').on(table.workspaceId, table.id),
    foreignKey({
      name: 'debts_wallet_fk',
      columns: [table.workspaceId, table.walletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    // One live debt for a card's or a Trả sau's wallet.
    uniqueIndex('debts_live_wallet_unique')
      .on(table.workspaceId, table.walletId)
      .where(sql`${table.deletedAt} is null`),
    check('debts_kind_check', isOneOf(table.kind, debtKindSchema.options)),
    check('debts_icon_check', isOneOf(table.icon, debtIconSchema.options)),
    check(
      'debts_shape_check',
      sql`((${table.kind} = 'credit_card' and ${table.walletId} is not null and ${table.statementDay} is not null and ${table.dueDay} is not null and ${table.minPayment} is not null and ${table.principal} is null and ${table.lender} is null) or (${table.kind} = 'installment' and ${table.walletId} is null and ${table.statementDay} is null and ${table.lender} is not null and ${table.principal} is not null and ${table.minPayment} is not null and ${table.dueDay} is not null) or (${table.kind} = 'personal' and ${table.walletId} is null and ${table.statementDay} is null and ${table.principal} is not null) or (${table.kind} = 'pay_later' and ${table.walletId} is not null and (${table.statementDay} is null or ${table.statementDay} in (14, 24)) and ${table.principal} is null and ${table.lender} is null))`,
    ),
    check('debts_apr_check', sql`${table.aprBps} between 0 and 10000`),
    check('debts_principal_check', sql`${table.principal} > 0`),
    check('debts_principal_max_check', isWithinMaxAmount(table.principal)),
    check('debts_min_payment_check', sql`${table.minPayment} > 0`),
    check('debts_min_payment_max_check', isWithinMaxAmount(table.minPayment)),
    check(
      'debts_schedule_paid_base_check',
      sql`${table.schedulePaidBase} >= 0`,
    ),
    check('debts_due_day_check', sql`${table.dueDay} between 1 and 31`),
    check(
      'debts_statement_day_check',
      sql`${table.statementDay} between 1 and 31`,
    ),
  ],
);

/** The expenses that the recorded payments of loans made. */
export const debtPayments = pgTable(
  'debt_payments',
  {
    workspaceId: uuid('workspace_id').notNull(),
    debtId: uuid('debt_id').notNull(),
    transactionId: uuid('transaction_id').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({
      name: 'debt_payments_pk',
      columns: [table.workspaceId, table.transactionId],
    }),
    index('debt_payments_debt_idx').on(table.workspaceId, table.debtId),
    foreignKey({
      name: 'debt_payments_debt_fk',
      columns: [table.workspaceId, table.debtId],
      foreignColumns: [debts.workspaceId, debts.id],
    }),
    foreignKey({
      name: 'debt_payments_transaction_fk',
      columns: [table.workspaceId, table.transactionId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }),
  ],
);

/** The upcoming payments of a debt: a date and an amount each (ADR-074). */
export const debtScheduleEntries = pgTable(
  'debt_schedule_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    debtId: uuid('debt_id').notNull(),
    dueOn: date('due_on', { mode: 'string' }).notNull(),
    amount: bigint('amount', { mode: 'bigint' }).notNull(),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex('debt_schedule_entries_date_unique').on(
      table.workspaceId,
      table.debtId,
      table.dueOn,
    ),
    foreignKey({
      name: 'debt_schedule_entries_debt_fk',
      columns: [table.workspaceId, table.debtId],
      foreignColumns: [debts.workspaceId, debts.id],
    }),
    check('debt_schedule_entries_amount_check', sql`${table.amount} > 0`),
    check(
      'debt_schedule_entries_amount_max_check',
      isWithinMaxAmount(table.amount),
    ),
  ],
);

/** How a workspace repays: one row, once the owner has chosen. */
export const debtSettings = pgTable(
  'debt_settings',
  {
    workspaceId: uuid('workspace_id')
      .primaryKey()
      .references(() => workspaces.id),
    strategy: text('strategy').$type<DebtStrategy>().notNull(),
    extraAmount: bigint('extra_amount', { mode: 'bigint' }).notNull(),
    ...timestamps(),
  },
  (table) => [
    check(
      'debt_settings_strategy_check',
      isOneOf(table.strategy, debtStrategySchema.options),
    ),
    check('debt_settings_extra_check', sql`${table.extraAmount} >= 0`),
    check(
      'debt_settings_extra_max_check',
      isWithinMaxAmount(table.extraAmount),
    ),
  ],
);
