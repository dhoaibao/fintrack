import {
  categoryColorTokenSchema,
  categoryKindSchema,
  type CategoryColorToken,
  type CategoryKind,
} from '@fintrack/shared';
import {
  check,
  foreignKey,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { isOneOf, timestamps } from '../database/columns.js';
import { workspaces } from '../workspace/workspace.schema.js';

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    parentId: uuid('parent_id'),
    name: text('name').notNull(),
    kind: text('kind').$type<CategoryKind>().notNull(),
    icon: text('icon').notNull(),
    colorToken: text('color_token').$type<CategoryColorToken>().notNull(),
    ...timestamps(),
  },
  (table) => [
    unique('categories_workspace_id_id_unique').on(table.workspaceId, table.id),
    // Includes workspace_id, so a parent cannot belong to another workspace.
    foreignKey({
      name: 'categories_parent_fk',
      columns: [table.workspaceId, table.parentId],
      foreignColumns: [table.workspaceId, table.id],
    }),
    check(
      'categories_kind_check',
      isOneOf(table.kind, categoryKindSchema.options),
    ),
    check(
      'categories_color_token_check',
      isOneOf(table.colorToken, categoryColorTokenSchema.options),
    ),
  ],
);
