import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/types.js';
import { categories } from './category.schema.js';
import { DEFAULT_CATEGORIES } from './default-categories.js';

@Injectable()
export class CategoryService {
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
}
