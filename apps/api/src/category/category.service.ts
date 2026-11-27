import { idSchema, type Category, type CategoryKind } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { categories } from './category.schema.js';
import { DEFAULT_CATEGORIES } from './default-categories.js';

@Injectable()
export class CategoryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async createDefaultCategories(tx: Tx, workspaceId: string) {
    const roots = DEFAULT_CATEGORIES.filter((c) => !c.parentName);
    const children = DEFAULT_CATEGORIES.filter((c) => c.parentName);

    const insertedRoots = await tx
      .insert(categories)
      .values(
        roots.map((category) => ({
          workspaceId,
          parentId: null,
          name: category.name,
          kind: category.kind,
          icon: category.icon,
          colorToken: category.colorToken,
        })),
      )
      .returning();

    const parentIds = new Map(insertedRoots.map((row) => [row.name, row.id]));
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
            name: category.name,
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
      .select({
        id: categories.id,
        parentId: categories.parentId,
        name: categories.name,
        kind: categories.kind,
        icon: categories.icon,
        colorToken: categories.colorToken,
      })
      .from(categories)
      .where(eq(categories.workspaceId, validWorkspaceId))
      .orderBy(asc(categories.kind), asc(categories.name), asc(categories.id));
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
