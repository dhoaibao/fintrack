import { sql } from 'drizzle-orm';
import { check, pgTable, smallint, text, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from '../database/columns.js';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().defaultRandom(),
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
