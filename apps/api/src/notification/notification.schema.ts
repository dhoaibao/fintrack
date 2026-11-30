import {
  notificationTypes,
  type NotificationPayloadWire,
  type NotificationType,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { isOneOf, timestamps } from '../database/columns.js';
import { workspaces } from '../workspace/workspace.schema.js';

/** `none` also covers an address that turned out not to be verified. */
export const emailStates = ['none', 'pending', 'sent', 'failed'] as const;
export type EmailState = (typeof emailStates)[number];

/** One notification of one member (ADR-038). */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type').$type<NotificationType>().notNull(),
    /** What it is about, so that one thing notifies once. */
    key: text('key').notNull(),
    /** A copy to display. No money figure is read back from it. */
    payload: jsonb('payload').$type<NotificationPayloadWire>().notNull(),
    inApp: boolean('in_app').notNull(),
    emailState: text('email_state').$type<EmailState>().notNull(),
    emailAttempts: smallint('email_attempts').notNull().default(0),
    readAt: timestamp('read_at', { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex('notifications_once_unique').on(
      table.workspaceId,
      table.userId,
      table.type,
      table.key,
    ),
    index('notifications_list_idx').on(
      table.workspaceId,
      table.userId,
      table.createdAt,
    ),
    index('notifications_pending_email_idx')
      .on(table.workspaceId)
      .where(sql`${table.emailState} = 'pending'`),
    check('notifications_type_check', isOneOf(table.type, notificationTypes)),
    check(
      'notifications_email_state_check',
      isOneOf(table.emailState, emailStates),
    ),
    check(
      'notifications_email_attempts_check',
      sql`${table.emailAttempts} >= 0`,
    ),
  ],
);

/** A member's switches for one type; no row means both are on. */
export const notificationSettings = pgTable(
  'notification_settings',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type').$type<NotificationType>().notNull(),
    inApp: boolean('in_app').notNull(),
    email: boolean('email').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({
      name: 'notification_settings_pk',
      columns: [table.workspaceId, table.userId, table.type],
    }),
    check(
      'notification_settings_type_check',
      isOneOf(table.type, notificationTypes),
    ),
  ],
);
