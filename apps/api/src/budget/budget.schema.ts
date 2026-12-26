import {
  budgetBucketRoles,
  budgetMethods,
  type BudgetBucketRole,
  type BudgetMethod,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { categories } from '../category/category.schema.js';
import { isOneOf, isWithinMaxAmount, timestamps } from '../database/columns.js';
import { transactions } from '../transaction/transaction.schema.js';
import { workspaces } from '../workspace/workspace.schema.js';
import type { BudgetSnapshot } from './budget.snapshot.js';

export const budgetPlanStatuses = ['draft', 'active'] as const;
export type BudgetPlanStatus = (typeof budgetPlanStatuses)[number];

/**
 * One plan per workspace: the method it runs, the income it was built from, and
 * whether zero-based has finished assigning it.
 */
export const budgetPlans = pgTable(
  'budget_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    method: text('method').$type<BudgetMethod>().notNull(),
    /** The income of the plan, in whole đồng. */
    income: bigint('income', { mode: 'bigint' }).notNull(),
    status: text('status')
      .$type<BudgetPlanStatus>()
      .notNull()
      .default('active'),
    /** Moves with every write, so a client's offer names the plan it saw. */
    revision: integer('revision').notNull().default(0),
    /** On payday the income follows the salary of the period (ADR-040). */
    splitOnPayday: boolean('split_on_payday').notNull().default(false),
    /** The first day of the period whose income the split last set. */
    splitPeriodStart: date('split_period_start', { mode: 'string' }),
    /** The end of a period offers its leftover to move to savings (ADR-040). */
    suggestLeftover: boolean('suggest_leftover').notNull().default(false),
    /** The first day of the period whose leftover the owner last moved. */
    leftoverPeriodStart: date('leftover_period_start', { mode: 'string' }),
    ...timestamps(),
  },
  (table) => [
    unique('budget_plans_workspace_id_unique').on(table.workspaceId),
    check('budget_plans_method_check', isOneOf(table.method, budgetMethods)),
    check('budget_plans_income_check', sql`${table.income} >= 0`),
    check('budget_plans_income_max_check', isWithinMaxAmount(table.income)),
    check(
      'budget_plans_status_check',
      isOneOf(table.status, budgetPlanStatuses),
    ),
    // Only zero-based may wait as a draft with money still unassigned.
    check('budget_plans_revision_check', sql`${table.revision} >= 0`),
    check(
      'budget_plans_draft_check',
      sql`${table.status} = 'active' or ${table.method} = 'zero_based'`,
    ),
  ],
);

/**
 * A jar, an envelope, or a zero-based line of one method. A bucket belongs to
 * the method that made it, so switching methods keeps each one's own limits.
 *
 * A group holds a share of the plan income; every other bucket holds a limit of
 * its own, and a child adds its spending to its parent's.
 */
export const budgetBuckets = pgTable(
  'budget_buckets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    method: text('method').$type<BudgetMethod>().notNull(),
    parentId: uuid('parent_id'),
    /** The name a default is known by, such as `savings`; null once renamed. */
    key: text('key'),
    role: text('role').$type<BudgetBucketRole>().notNull(),
    name: text('name').notNull(),
    /** The share of the income that a group holds, in basis points. */
    shareBps: smallint('share_bps'),
    limitAmount: bigint('limit_amount', { mode: 'bigint' })
      .notNull()
      .default(sql`0`),
    position: smallint('position').notNull(),
    ...timestamps(),
  },
  (table) => [
    unique('budget_buckets_workspace_id_id_unique').on(
      table.workspaceId,
      table.id,
    ),
    // The target of the mapping's foreign key, which keeps a bucket in its method.
    unique('budget_buckets_workspace_method_id_unique').on(
      table.workspaceId,
      table.method,
      table.id,
    ),
    // A null key passes, so buckets without a default name do not collide.
    unique('budget_buckets_workspace_method_key_unique').on(
      table.workspaceId,
      table.method,
      table.key,
    ),
    // Composite, so a child cannot belong to another workspace or method.
    foreignKey({
      name: 'budget_buckets_parent_fk',
      columns: [table.workspaceId, table.method, table.parentId],
      foreignColumns: [table.workspaceId, table.method, table.id],
    }).onDelete('cascade'),
    index('budget_buckets_workspace_method_position_idx').on(
      table.workspaceId,
      table.method,
      table.position,
    ),
    check('budget_buckets_method_check', isOneOf(table.method, budgetMethods)),
    check('budget_buckets_role_check', isOneOf(table.role, budgetBucketRoles)),
    check(
      'budget_buckets_share_check',
      sql`${table.shareBps} is null or ${table.shareBps} between 0 and 10000`,
    ),
    // A group holds a share of the income; nothing else holds a share.
    check(
      'budget_buckets_group_share_check',
      sql`(${table.role} = 'group') = (${table.shareBps} is not null)`,
    ),
    check('budget_buckets_limit_check', sql`${table.limitAmount} >= 0`),
    check(
      'budget_buckets_limit_max_check',
      isWithinMaxAmount(table.limitAmount),
    ),
    check('budget_buckets_position_check', sql`${table.position} >= 0`),
  ],
);

/**
 * The bucket of a method that a category's spending belongs to. Each method has
 * its own rows, so switching methods regroups spending and changes nothing else.
 */
export const budgetCategoryMappings = pgTable(
  'budget_category_mappings',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    method: text('method').$type<BudgetMethod>().notNull(),
    categoryId: uuid('category_id').notNull(),
    bucketId: uuid('bucket_id').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({
      columns: [table.workspaceId, table.method, table.categoryId],
    }),
    foreignKey({
      name: 'budget_category_mappings_category_fk',
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }).onDelete('cascade'),
    // Includes the method, so a category cannot map to another method's bucket.
    foreignKey({
      name: 'budget_category_mappings_bucket_fk',
      columns: [table.workspaceId, table.method, table.bucketId],
      foreignColumns: [
        budgetBuckets.workspaceId,
        budgetBuckets.method,
        budgetBuckets.id,
      ],
    }).onDelete('cascade'),
    check(
      'budget_category_mappings_method_check',
      isOneOf(table.method, budgetMethods),
    ),
  ],
);

/**
 * An income transaction that the owner unticked, so that the budget does not
 * split it (ADR-105). Every other income counts, later ones included, so only
 * these have a row. It outlives a delete and a move of its transaction.
 */
export const budgetIncomeExclusions = pgTable(
  'budget_income_exclusions',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    transactionId: uuid('transaction_id').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.transactionId] }),
    // Composite, so a transaction of another workspace cannot be named.
    foreignKey({
      name: 'budget_income_exclusions_transaction_fk',
      columns: [table.workspaceId, table.transactionId],
      foreignColumns: [transactions.workspaceId, transactions.id],
    }).onDelete('cascade'),
  ],
);

// The two tables below, and the plan's income, status, split, and leftover
// columns, belong to the budget before ADR-105. No code reads them any more; they
// stay so that the image before it can still run.

/**
 * A confirmed first day of the period, from the day it applies to. The open
 * period keeps the boundary it had; a bridging period covers the days up to the
 * nearest start day of the new one, so that no day is missing or counted twice.
 */
export const budgetStartDays = pgTable(
  'budget_start_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    startDay: smallint('start_day').notNull(),
    /** The first day that the new start day covers. */
    effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
    /** The last day of the bridging period; null when there was none to add. */
    bridgingEnd: date('bridging_end', { mode: 'string' }),
    previousStartDay: smallint('previous_start_day'),
    confirmedBy: uuid('confirmed_by')
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    unique('budget_start_days_workspace_effective_unique').on(
      table.workspaceId,
      table.effectiveFrom,
    ),
    index('budget_start_days_workspace_effective_idx').on(
      table.workspaceId,
      table.effectiveFrom,
    ),
    check(
      'budget_start_days_start_day_check',
      sql`${table.startDay} between 1 and 28`,
    ),
    check(
      'budget_start_days_previous_start_day_check',
      sql`${table.previousStartDay} is null or ${table.previousStartDay} between 1 and 28`,
    ),
    check(
      'budget_start_days_bridging_check',
      sql`${table.bridgingEnd} is null or ${table.bridgingEnd} >= ${table.effectiveFrom}`,
    ),
  ],
);

/**
 * A closed period: its plan and its spending, frozen. Nothing writes to a row
 * once it exists, and reading it never follows the ledger again.
 */
export const budgetPeriodSnapshots = pgTable(
  'budget_period_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    periodEnd: date('period_end', { mode: 'string' }).notNull(),
    method: text('method').$type<BudgetMethod>().notNull(),
    income: bigint('income', { mode: 'bigint' }).notNull(),
    /** The limits, the mapping, and the spending that the period closed with. */
    snapshot: jsonb('snapshot').$type<BudgetSnapshot>().notNull(),
    /** The owner who closed it by hand, or null when the job did (ADR-033). */
    closedBy: uuid('closed_by').references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    unique('budget_period_snapshots_workspace_start_unique').on(
      table.workspaceId,
      table.periodStart,
    ),
    check(
      'budget_period_snapshots_period_check',
      sql`${table.periodEnd} >= ${table.periodStart}`,
    ),
    check(
      'budget_period_snapshots_method_check',
      isOneOf(table.method, budgetMethods),
    ),
    check('budget_period_snapshots_income_check', sql`${table.income} >= 0`),
    check(
      'budget_period_snapshots_income_max_check',
      isWithinMaxAmount(table.income),
    ),
  ],
);
