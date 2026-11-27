import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { isOneOf, timestamps } from '../database/columns.js';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    personalUserId: uuid('personal_user_id')
      .unique()
      .references(() => users.id),
    name: text('name').notNull(),
    currency: text('currency').notNull().default('VND'),
    timezone: text('timezone').notNull().default('Asia/Ho_Chi_Minh'),
    monthStartDay: smallint('month_start_day').notNull().default(1),
    ...timestamps(),
  },
  (table) => [
    // Capped at 28 so that every month has the day.
    check(
      'workspaces_month_start_day_check',
      sql`${table.monthStartDay} between 1 and 28`,
    ),
  ],
);

export const workspaceRoles = ['owner', 'member'] as const;
export type WorkspaceRole = (typeof workspaceRoles)[number];

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').$type<WorkspaceRole>().notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('workspace_members_user_id_idx').on(table.userId),
    check('workspace_members_role_check', isOneOf(table.role, workspaceRoles)),
  ],
);
