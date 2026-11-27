import { categorySchema } from '@fintrack/shared';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { CategoryService } from './category.service.js';

@Controller('workspaces/:workspaceId/categories')
@UseGuards(WorkspaceGuard)
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Get()
  async list(@Param('workspaceId') workspaceId: string) {
    const items = await this.categoryService.listOrdered(workspaceId);
    return {
      categories: items.map((category) => z.encode(categorySchema, category)),
    };
  }
}
