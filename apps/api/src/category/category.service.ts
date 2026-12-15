import {
  DEFAULT_CATEGORY_NAMES,
  idSchema,
  type Category,
  type CategoryKind,
  type CreateCategoryInput,
  type Language,
} from '@fintrack/shared';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { categories } from './category.schema.js';
import {
  DEFAULT_CATEGORIES,
  defaultCategoryName,
  defaultNameOf,
} from './default-categories.js';

const CATEGORY_COLUMNS = {
  id: categories.id,
  parentId: categories.parentId,
  name: categories.name,
  kind: categories.kind,
  icon: categories.icon,
  colorToken: categories.colorToken,
};

const KEYED_COLUMNS = {
  ...CATEGORY_COLUMNS,
  defaultKey: categories.defaultKey,
};

/** One form of a name, so that case and Unicode composition do not differ. */
function nameKey(name: string): string {
  return name.normalize('NFC').trim().toLowerCase();
}

@Injectable()
export class CategoryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async createDefaultCategories(
    tx: Tx,
    workspaceId: string,
    language: Language,
  ) {
    const roots = DEFAULT_CATEGORIES.filter((c) => !c.parentName);
    const children = DEFAULT_CATEGORIES.filter((c) => c.parentName);

    const insertedRoots = await tx
      .insert(categories)
      .values(
        roots.map((category) => ({
          workspaceId,
          parentId: null,
          name: defaultCategoryName(category, language),
          kind: category.kind,
          icon: category.icon,
          colorToken: category.colorToken,
          defaultKey: category.key,
        })),
      )
      .returning();

    // By the Vietnamese name, which is how a child names its parent.
    const parentIds = new Map(
      roots.map((category) => [
        category.name,
        insertedRoots.find(
          (row) => row.name === defaultCategoryName(category, language),
        )?.id,
      ]),
    );
    if (children.length === 0) return insertedRoots;

    const insertedChildren = await tx
      .insert(categories)
      .values(
        children.map((category) => {
          const parentId = parentIds.get(category.parentName!);
          if (!parentId) {
            throw new Error(
              `Missing parent category: ${category.parentName ?? ''}`,
            );
          }
          return {
            workspaceId,
            parentId,
            name: defaultCategoryName(category, language),
            kind: category.kind,
            icon: category.icon,
            colorToken: category.colorToken,
            defaultKey: category.key,
          };
        }),
      )
      .returning();

    return [...insertedRoots, ...insertedChildren];
  }

  /**
   * A default category is named in `language` while its row still holds its
   * key; any other row, and every row without a `language`, keeps its stored
   * name. The order is the database's, unless a name changed.
   */
  async listOrdered(
    workspaceId: string,
    language?: Language,
  ): Promise<Category[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await this.db
      .select(KEYED_COLUMNS)
      .from(categories)
      .where(eq(categories.workspaceId, validWorkspaceId))
      .orderBy(asc(categories.kind), asc(categories.name), asc(categories.id));

    let renamed = false;
    const shown = rows.map(({ defaultKey, ...category }) => {
      if (language === undefined || defaultKey === null) return category;
      const name = defaultNameOf(defaultKey, language);
      if (name === category.name) return category;
      renamed = true;
      return { ...category, name };
    });
    if (!renamed || language === undefined) return shown;

    const collator = new Intl.Collator(language);
    return shown.sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        collator.compare(a.name, b.name) ||
        a.id.localeCompare(b.id),
    );
  }

  /**
   * A top-level category whose name no other category of its kind has, ignoring
   * case. No index holds that rule, so the creates of a workspace take turns.
   */
  async create(
    workspaceId: string,
    input: CreateCategoryInput,
  ): Promise<Category> {
    // Canonical, so that two spellings of one workspace take the same lock.
    const id = idSchema.parse(workspaceId).toLowerCase();
    return runInWorkspace(this.db, id, async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${'category:' + id})::bigint)`,
      );
      const taken = await tx
        .select({ name: categories.name, defaultKey: categories.defaultKey })
        .from(categories)
        .where(
          and(eq(categories.workspaceId, id), eq(categories.kind, input.kind)),
        );
      const key = nameKey(input.name);
      // A default category is taken in both languages, whichever one its row
      // was written in.
      const names = taken.flatMap((row) =>
        row.defaultKey === null
          ? [row.name]
          : [
              row.name,
              ...Object.values(DEFAULT_CATEGORY_NAMES[row.defaultKey]),
            ],
      );
      if (names.some((name) => nameKey(name) === key)) {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'A category of this kind already has the name',
        );
      }
      const [created] = await tx
        .insert(categories)
        .values({
          workspaceId: id,
          parentId: null,
          name: input.name,
          kind: input.kind,
          icon: input.icon,
          colorToken: input.colorToken,
        })
        .returning(CATEGORY_COLUMNS);
      return created!;
    });
  }

  async findInWorkspace(
    workspaceId: string,
    categoryId: string,
    reader: Db | Tx = this.db,
  ): Promise<{ id: string; kind: CategoryKind } | null> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validCategoryId = idSchema.parse(categoryId);
    const [row] = await reader
      .select({ id: categories.id, kind: categories.kind })
      .from(categories)
      .where(
        and(
          eq(categories.workspaceId, validWorkspaceId),
          eq(categories.id, validCategoryId),
        ),
      )
      .limit(1);
    return row ?? null;
  }
}
