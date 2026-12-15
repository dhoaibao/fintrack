import {
  categorySchema,
  createCategoryInputSchema,
  type CreateCategoryInput,
} from '@fintrack/shared';
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { UserDirectoryService } from '../auth/user-directory.service.js';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { CategoryService } from './category.service.js';

@Controller('workspaces/:workspaceId')
@UseGuards(WorkspaceGuard)
export class CategoryController {
  constructor(
    private readonly categoryService: CategoryService,
    private readonly users: UserDirectoryService,
  ) {}

  @Get('categories')
  async list(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    // A default category is named in the language of whoever reads it.
    const items = await this.categoryService.listOrdered(
      workspaceId,
      await this.users.languageOf(session.user.id),
    );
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
}
