import { check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { isOneOf } from '../database/columns.js';

export const auditActions = [
  'admin.grant',
  'admin.revoke',
  'user.disable',
  'user.enable',
  'user.sign_out_all',
] as const;
export type AuditAction = (typeof auditActions)[number];

// What admins did (ADR-087). It belongs to no workspace, and the user ids have
// no foreign key, so that a row outlives its user.
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Null for the command line. */
    actorUserId: uuid('actor_user_id'),
    action: text('action').$type<AuditAction>().notNull(),
    targetUserId: uuid('target_user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('audit_logs_action_check', isOneOf(table.action, auditActions)),
  ],
);
