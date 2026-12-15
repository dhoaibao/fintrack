import {
  categoryColorTokenSchema,
  categoryKindSchema,
  DEFAULT_CATEGORY_NAMES,
  type CategoryColorToken,
  type CategoryKind,
  type DefaultCategoryKey,
} from '@fintrack/shared';
import {
  check,
  foreignKey,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/auth.schema.js';
import { isOneOf, timestamps } from '../database/columns.js';
import { wallets } from '../wallet/wallet.schema.js';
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
    // Which default category the row is, until its name is the user's; null for
    // every other row. The API shows a keyed row in the reader's language.
    defaultKey: text('default_key').$type<DefaultCategoryKey>(),
    ...timestamps(),
  },
  (table) => [
    unique('categories_workspace_id_id_unique').on(table.workspaceId, table.id),
    // Nulls never collide, so any number of user categories may have no key.
    unique('categories_workspace_default_key_unique').on(
      table.workspaceId,
      table.defaultKey,
    ),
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
    check(
      'categories_default_key_check',
      isOneOf(table.defaultKey, Object.keys(DEFAULT_CATEGORY_NAMES)),
    ),
  ],
);

/** The category, and sometimes the wallet, that the user gives to some words. */
export const merchantRules = pgTable(
  'merchant_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    pattern: text('pattern').notNull(),
    categoryId: uuid('category_id').notNull(),
    walletId: uuid('wallet_id'),
    // The title the user saved; null keeps the words that were typed.
    title: text('title'),
    ...timestamps(),
  },
  (table) => [
    unique('merchant_rules_workspace_pattern_unique').on(
      table.workspaceId,
      table.pattern,
    ),
    foreignKey({
      name: 'merchant_rules_category_fk',
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }),
    foreignKey({
      name: 'merchant_rules_wallet_fk',
      columns: [table.workspaceId, table.walletId],
      foreignColumns: [wallets.workspaceId, wallets.id],
    }),
  ],
);
