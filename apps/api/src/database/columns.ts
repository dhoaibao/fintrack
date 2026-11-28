import { MAX_VND_AMOUNT } from '@fintrack/shared';
import { sql, type AnyColumn } from 'drizzle-orm';
import { timestamp } from 'drizzle-orm/pg-core';

export function timestamps() {
  return {
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  };
}

/**
 * A check condition limiting a column to fixed values. The values are inlined
 * because DDL takes no parameters, so pass only constants from the code.
 */
export function isOneOf(column: AnyColumn, values: readonly string[]) {
  const list = values.map((value) => `'${value}'`).join(', ');
  return sql`${column} in (${sql.raw(list)})`;
}

/**
 * A check condition capping a stored money column at `MAX_VND_AMOUNT`, inlined
 * for the same reason. Changing the constant needs a new migration.
 */
export function isWithinMaxAmount(column: AnyColumn) {
  return sql`${column} <= ${sql.raw(MAX_VND_AMOUNT.toString())}`;
}
