import {
  aiCallOutcomeSchema,
  aiProtocolSchema,
  type AiCallOutcome,
  type AiProtocol,
  type ParseRecordItemWire,
  type PendingRecordWire,
  SavedItemWire,
  SaveQuickAddItemWire,
} from '@fintrack/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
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
    /**
     * The profile whose result was used; null once the profile is deleted, and
     * in a record from before ADR-096 that the rules read alone. Only an id
     * read from the same workspace is stored.
     */
    providerId: uuid('provider_id').references(() => aiProviders.id, {
      onDelete: 'set null',
    }),
    /** Whether the first profile gave no result; null when none was tried. */
    firstProviderFailed: boolean('first_provider_failed'),
    result: jsonb('result').$type<ParseRecordItemWire[]>().notNull(),
    /** What the user saved, which shows what was corrected or left out. */
    savedItems: jsonb('saved_items').$type<SaveQuickAddItemWire[]>(),
    correctFirstTry: boolean('correct_first_try'),
    pending: jsonb('pending').$type<PendingRecordWire>(),
    ...timestamps(),
  },
  (table) => [
    unique('ai_parses_workspace_id_id_unique').on(table.workspaceId, table.id),
    check('ai_parses_status_check', isOneOf(table.status, aiParseStatuses)),
    check('ai_parses_latency_check', sql`${table.latencyMs} >= 0`),
    index('ai_parses_workspace_pending_index')
      .on(table.workspaceId, table.createdAt)
      .where(sql`${table.pending} is not null`),
    check(
      'ai_parses_pending_status_check',
      sql`${table.pending} is null or ${table.status} = 'saved'`,
    ),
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

/**
 * The provider profiles of a workspace. Deleting one removes its row, and with
 * it the stored key.
 */
export const aiProviders = pgTable(
  'ai_providers',
  {
    id: uuid('id').primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    protocol: text('protocol').$type<AiProtocol>().notNull(),
    name: text('name').notNull(),
    baseUrl: text('base_url').notNull(),
    model: text('model').notNull(),
    /** From `encryptProviderKey`, which binds it to this row. */
    apiKeyEnc: text('api_key_enc').notNull(),
    keyLast4: text('key_last4').notNull(),
    keyVersion: integer('key_version').notNull(),
    // A `real` would not give 0.2 back.
    temperature: doublePrecision('temperature').notNull(),
    timeoutMs: integer('timeout_ms').notNull(),
    /** The place in the fallback chain: 1 to the number of profiles. */
    priority: integer('priority').notNull(),
    enabled: boolean('enabled').notNull(),
    /** How the last call with this key ended; null before the first one. */
    lastOutcome: text('last_outcome').$type<AiCallOutcome>(),
    lastHttpStatus: integer('last_http_status'),
    lastLatencyMs: integer('last_latency_ms'),
    ...timestamps(),
  },
  (table) => [
    // Not unique: reordering moves the places one row at a time.
    index('ai_providers_workspace_priority_index').on(
      table.workspaceId,
      table.priority,
    ),
    check(
      'ai_providers_protocol_check',
      isOneOf(table.protocol, aiProtocolSchema.options),
    ),
    check('ai_providers_key_last4_check', sql`length(${table.keyLast4}) = 4`),
    check(
      'ai_providers_temperature_check',
      sql`${table.temperature} between 0 and 1`,
    ),
    check(
      'ai_providers_timeout_check',
      sql`${table.timeoutMs} between 1000 and 30000`,
    ),
    check('ai_providers_priority_check', sql`${table.priority} >= 1`),
    check(
      'ai_providers_last_outcome_check',
      isOneOf(table.lastOutcome, aiCallOutcomeSchema.options),
    ),
    check(
      'ai_providers_last_call_shape_check',
      sql`(${table.lastOutcome} is null) = (${table.lastLatencyMs} is null) and (${table.lastOutcome} is not null or ${table.lastHttpStatus} is null)`,
    ),
    check('ai_providers_last_latency_check', sql`${table.lastLatencyMs} >= 0`),
  ],
);
