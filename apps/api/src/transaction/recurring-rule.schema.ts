import {
  recurringPauseReasonSchema,
  recurringRuleKindSchema,
  type RecurringPauseReason,
  type RecurringRuleKind,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { categories } from '../category/category.schema.js';
import { isOneOf, isWithinMaxAmount, timestamps } from '../database/columns.js';
import { wallets } from '../wallet/wallet.schema.js';
import { workspaces } from '../workspace/workspace.schema.js';

/**
 * A recurring rule: the template of an income or an expense, and the schedule it
 * repeats on (ADR-033, ADR-034). The template has typed columns, so the
 * database checks its money and keeps its references in the workspace. The
 * dates are local calendar days of the workspace.
 */
export const recurringRules = pgTable(
  'recurring_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    kind: text('kind').$type<RecurringRuleKind>().notNull(),
    amount: bigint('amount', { mode: 'bigint' }).notNull(),
    walletId: uuid('wallet_id').notNull(),
    categoryId: uuid('category_id').notNull(),
    title: text('title'),
    note: text('note'),
    rrule: text('rrule').notNull(),
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    /** The earliest date still owed; null when no date is left. */
    nextRunOn: date('next_run_on', { mode: 'string' }),
    pausedAt: timestamp('paused_at', { withTimezone: true }),
    pauseReason: text('pause_reason').$type<RecurringPauseReason>(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    unique('recurring_rules_workspace_id_id_unique').on(
      table.workspaceId,
      table.id,
    ),
    foreignKey({
      name: 'recurring_rules_wallet_fk',
      columns: [table.workspaceId, table.walletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
    foreignKey({
      name: 'recurring_rules_category_fk',
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }),
    // What the jobs look for: the dates that active rules owe.
    index('recurring_rules_due_idx')
      .on(table.nextRunOn)
      .where(sql`${table.pausedAt} is null and ${table.deletedAt} is null`),
    check(
      'recurring_rules_kind_check',
      isOneOf(table.kind, recurringRuleKindSchema.options),
    ),
    check('recurring_rules_amount_check', sql`${table.amount} > 0`),
    check('recurring_rules_amount_max_check', isWithinMaxAmount(table.amount)),
    check(
      'recurring_rules_next_run_check',
      sql`${table.nextRunOn} is null or ${table.nextRunOn} >= ${table.startsOn}`,
    ),
    check(
      'recurring_rules_pause_check',
      sql`(${table.pausedAt} is null) = (${table.pauseReason} is null)`,
    ),
    check(
      'recurring_rules_pause_reason_check',
      isOneOf(table.pauseReason, recurringPauseReasonSchema.options),
    ),
  ],
);
