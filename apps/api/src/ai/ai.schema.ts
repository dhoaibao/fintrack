import type {
  ParseRecordItemWire,
  SavedItemWire,
  SaveQuickAddItemWire,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { isOneOf, timestamps } from '../database/columns.js';
import { workspaces } from '../workspace/workspace.schema.js';

/** A parse is saved at most once, and undoing it does not reopen it. */
export const aiParseStatuses = ['parsed', 'saved', 'undone'] as const;
export type AiParseStatus = (typeof aiParseStatuses)[number];

// The JSON columns hold the wire form of the shared schemas, so money in them
// is a digit string.
export const aiParses = pgTable(
  'ai_parses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    inputText: text('input_text').notNull(),
    status: text('status').$type<AiParseStatus>().notNull().default('parsed'),
    latencyMs: integer('latency_ms').notNull(),
    result: jsonb('result').$type<ParseRecordItemWire[]>().notNull(),
    /** What the user saved, which shows what was corrected or left out. */
    savedItems: jsonb('saved_items').$type<SaveQuickAddItemWire[]>(),
    correctFirstTry: boolean('correct_first_try'),
    ...timestamps(),
  },
  (table) => [
    unique('ai_parses_workspace_id_id_unique').on(table.workspaceId, table.id),
    check('ai_parses_status_check', isOneOf(table.status, aiParseStatuses)),
    check('ai_parses_latency_check', sql`${table.latencyMs} >= 0`),
    check(
      'ai_parses_saved_shape_check',
      sql`(${table.status} = 'parsed') = (${table.savedItems} is null) and (${table.savedItems} is null) = (${table.correctFirstTry} is null)`,
    ),
  ],
);

export const correctionExamples = pgTable(
  'correction_examples',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    aiParseId: uuid('ai_parse_id').notNull(),
    itemText: text('item_text').notNull(),
    corrected: jsonb('corrected').$type<SavedItemWire>().notNull(),
    ...timestamps(),
  },
  (table) => [
    // Cascades, so that no example outlives the parse it quotes.
    foreignKey({
      name: 'correction_examples_parse_fk',
      columns: [table.workspaceId, table.aiParseId],
      foreignColumns: [aiParses.workspaceId, aiParses.id],
    }).onDelete('cascade'),
  ],
);
