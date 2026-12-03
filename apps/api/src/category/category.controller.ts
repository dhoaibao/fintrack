import {
  categorySchema,
  createCategoryInputSchema,
  merchantRulesResponseSchema,
  type CreateCategoryInput,
} from '@fintrack/shared';
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { CategoryService } from './category.service.js';

@Controller('workspaces/:workspaceId')
@UseGuards(WorkspaceGuard)
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Get('categories')
  async list(@Param('workspaceId') workspaceId: string) {
    const items = await this.categoryService.listOrdered(workspaceId);
    return {
      categories: items.map((category) => z.encode(categorySchema, category)),
    };
  }

  @Post('categories')
  async create(
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createCategoryInputSchema }) body: CreateCategoryInput,
  ) {
    const created = await this.categoryService.create(workspaceId, body);
    return z.encode(categorySchema, created);
  }

  /** What the browser needs to preview quick add without sending the text. */
  @Get('merchant-rules')
  async listRules(@Param('workspaceId') workspaceId: string) {
    const rules = await this.categoryService.listMerchantRules(workspaceId);
    return z.encode(merchantRulesResponseSchema, { rules });
  }
}
