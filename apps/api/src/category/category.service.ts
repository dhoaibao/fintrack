import {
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
import { categories, merchantRules } from './category.schema.js';
import {
  DEFAULT_CATEGORIES,
  defaultCategoryName,
} from './default-categories.js';

const CATEGORY_COLUMNS = {
  id: categories.id,
  parentId: categories.parentId,
  name: categories.name,
  kind: categories.kind,
  icon: categories.icon,
  colorToken: categories.colorToken,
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
          };
        }),
      )
      .returning();

    return [...insertedRoots, ...insertedChildren];
  }

  async listOrdered(workspaceId: string): Promise<Category[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    return this.db
      .select(CATEGORY_COLUMNS)
      .from(categories)
      .where(eq(categories.workspaceId, validWorkspaceId))
      .orderBy(asc(categories.kind), asc(categories.name), asc(categories.id));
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
        .select({ name: categories.name })
        .from(categories)
        .where(
          and(eq(categories.workspaceId, id), eq(categories.kind, input.kind)),
        );
      const key = nameKey(input.name);
      if (taken.some((row) => nameKey(row.name) === key)) {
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

  /** The rules that quick add matches the words of an item against. */
  async listMerchantRules(workspaceId: string): Promise<
    {
      pattern: string;
      categoryId: string;
      walletId: string | null;
      title: string | null;
    }[]
  > {
    const validWorkspaceId = idSchema.parse(workspaceId);
    return this.db
      .select({
        pattern: merchantRules.pattern,
        categoryId: merchantRules.categoryId,
        walletId: merchantRules.walletId,
        title: merchantRules.title,
      })
      .from(merchantRules)
      .where(eq(merchantRules.workspaceId, validWorkspaceId));
  }

  /**
   * Creates or updates the rule for `pattern`, which must be the `pattern` of a
   * `RuleItem`. Without a `walletId`, a rule keeps the wallet it has. The
   * category and the wallet must be known to belong to the workspace. The title
   * always replaces the one the rule has, null included. A caller
   * that writes several rules in one transaction must write them in the order of
   * their patterns, so that two such callers cannot deadlock.
   */
  async upsertMerchantRule(
    tx: Tx,
    workspaceId: string,
    rule: {
      pattern: string;
      categoryId: string;
      walletId?: string;
      title: string | null;
      createdBy: string;
    },
  ): Promise<void> {
    const values = {
      workspaceId: idSchema.parse(workspaceId),
      pattern: rule.pattern,
      categoryId: idSchema.parse(rule.categoryId),
      createdBy: idSchema.parse(rule.createdBy),
      title: rule.title,
      ...(rule.walletId !== undefined && {
        walletId: idSchema.parse(rule.walletId),
      }),
    };
    await tx
      .insert(merchantRules)
      .values(values)
      .onConflictDoUpdate({
        target: [merchantRules.workspaceId, merchantRules.pattern],
        set: {
          categoryId: values.categoryId,
          title: values.title,
          ...(values.walletId !== undefined && { walletId: values.walletId }),
          updatedAt: new Date(),
        },
      });
  }

  /**
   * Sets the title of the rule for `pattern` when there is one; it creates none.
   * The same order of patterns as `upsertMerchantRule` applies to a caller that
   * writes several rules in one transaction.
   */
  async setMerchantRuleTitle(
    tx: Tx,
    workspaceId: string,
    pattern: string,
    title: string | null,
  ): Promise<void> {
    await tx
      .update(merchantRules)
      .set({ title, updatedAt: new Date() })
      .where(
        and(
          eq(merchantRules.workspaceId, idSchema.parse(workspaceId)),
          eq(merchantRules.pattern, pattern),
        ),
      );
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
