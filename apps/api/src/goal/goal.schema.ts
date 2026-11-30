import {
  goalIconSchema,
  goalKindSchema,
  MAX_CONTRIBUTION_DAY,
  MAX_EMERGENCY_MONTHS,
  type GoalIcon,
  type GoalKind,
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

/** Inlined, because DDL takes no parameters. Pass constants only. */
const inline = (value: number) => sql.raw(value.toString());

/**
 * The emergency fund and deadline goals (ADR-036). A goal holds no money of its
 * own: what it has saved is the balance of its wallet.
 */
export const goals = pgTable(
  'goals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    kind: text('kind').$type<GoalKind>().notNull(),
    name: text('name').notNull(),
    icon: text('icon').$type<GoalIcon>(),
    target: bigint('target', { mode: 'bigint' }),
    /** The first day of the deadline month. */
    deadline: date('deadline', { mode: 'string' }),
    /** The months of spending that the emergency fund aims to cover. */
    months: smallint('months'),
    walletId: uuid('wallet_id').notNull(),
    autoAmount: bigint('auto_amount', { mode: 'bigint' }),
    autoDay: smallint('auto_day'),
    autoWalletId: uuid('auto_wallet_id'),
    /** Set only while auto-contribution is on: the next date still owed. */
    nextContributionOn: date('next_contribution_on', { mode: 'string' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    unique('goals_workspace_id_id_unique').on(table.workspaceId, table.id),
    foreignKey({
      name: 'goals_wallet_fk',
      columns: [table.workspaceId, table.walletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    foreignKey({
      name: 'goals_auto_wallet_fk',
      columns: [table.workspaceId, table.autoWalletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    // One live goal for a wallet, and one live emergency fund.
    uniqueIndex('goals_live_wallet_unique')
      .on(table.workspaceId, table.walletId)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('goals_live_emergency_unique')
      .on(table.workspaceId)
      .where(sql`${table.kind} = 'emergency' and ${table.deletedAt} is null`),
    // What the contribution job looks for.
    index('goals_due_idx')
      .on(table.nextContributionOn)
      .where(
        sql`${table.nextContributionOn} is not null and ${table.deletedAt} is null`,
      ),
    check('goals_kind_check', isOneOf(table.kind, goalKindSchema.options)),
    check('goals_icon_check', isOneOf(table.icon, goalIconSchema.options)),
    check(
      'goals_shape_check',
      sql`((${table.kind} = 'sinking' and ${table.icon} is not null and ${table.target} is not null and ${table.deadline} is not null and ${table.months} is null) or (${table.kind} = 'emergency' and ${table.icon} is null and ${table.target} is null and ${table.deadline} is null and ${table.months} is not null))`,
    ),
    check('goals_target_check', sql`${table.target} > 0`),
    check('goals_target_max_check', isWithinMaxAmount(table.target)),
    check('goals_deadline_check', sql`extract(day from ${table.deadline}) = 1`),
    check(
      'goals_months_check',
      sql`${table.months} between 1 and ${inline(MAX_EMERGENCY_MONTHS)}`,
    ),
    check(
      'goals_auto_shape_check',
      sql`num_nulls(${table.autoAmount}, ${table.autoDay}, ${table.autoWalletId}) in (0, 3)`,
    ),
    check(
      'goals_auto_on_check',
      sql`${table.nextContributionOn} is null or ${table.autoAmount} is not null`,
    ),
    check('goals_auto_amount_check', sql`${table.autoAmount} > 0`),
    check('goals_auto_amount_max_check', isWithinMaxAmount(table.autoAmount)),
    check(
      'goals_auto_day_check',
      sql`${table.autoDay} between 1 and ${inline(MAX_CONTRIBUTION_DAY)}`,
    ),
    check(
      'goals_auto_wallet_check',
      sql`${table.autoWalletId} <> ${table.walletId}`,
    ),
  ],
);

/**
 * The due dates that have had their auto-contribution. One row for a goal and a
 * date, so no run makes one twice, and a deleted transfer is not made again.
 */
export const goalContributions = pgTable(
  'goal_contributions',
  {
    workspaceId: uuid('workspace_id').notNull(),
    goalId: uuid('goal_id').notNull(),
    dueOn: date('due_on', { mode: 'string' }).notNull(),
    transactionId: uuid('transaction_id').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({
      name: 'goal_contributions_pk',
      columns: [table.workspaceId, table.goalId, table.dueOn],
    }),
    unique('goal_contributions_transaction_unique').on(
      table.workspaceId,
      table.transactionId,
    ),
    foreignKey({
      name: 'goal_contributions_goal_fk',
      columns: [table.workspaceId, table.goalId],
      foreignColumns: [goals.workspaceId, goals.id],
    }),
    foreignKey({
      name: 'goal_contributions_transaction_fk',
      columns: [table.workspaceId, table.transactionId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }),
  ],
);
