import {
  budgetBucketCreateSchema,
  budgetBucketUpdateSchema,
  budgetCoverSchema,
  budgetIncomeUpdateSchema,
  budgetMappingUpdateSchema,
  budgetPlanUpdateSchema,
  budgetSetupSchema,
  budgetSharesSchema,
  budgetViewQuerySchema,
  budgetViewSchema,
  type BudgetBucketCreate,
  type BudgetBucketUpdate,
  type BudgetCover,
  type BudgetIncomeUpdate,
  type BudgetMappingUpdate,
  type BudgetPlanUpdate,
  type BudgetSetup,
  type BudgetShares,
  type BudgetViewQuery,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { UserDirectoryService } from '../auth/user-directory.service.js';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { BudgetService } from './budget.service.js';
import { BudgetWriteService } from './budget-write.service.js';

@Controller('workspaces/:workspaceId/budget')
@UseGuards(WorkspaceGuard)
export class BudgetController {
  constructor(
    private readonly budgetService: BudgetService,
    private readonly budgetWriteService: BudgetWriteService,
    private readonly users: UserDirectoryService,
  ) {}

  @Get()
  async view(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Query({ schema: budgetViewQuerySchema }) query: BudgetViewQuery,
  ) {
    const view = await this.budgetService.getView(workspaceId, {
      month: query.month,
      language: await this.users.languageOf(session.user.id),
    });
    return z.encode(budgetViewSchema, view);
  }

  @Post()
  async setup(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetSetupSchema }) body: BudgetSetup,
  ) {
    const view = await this.budgetWriteService.setup(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Patch()
  async updatePlan(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetPlanUpdateSchema }) body: BudgetPlanUpdate,
  ) {
    const view = await this.budgetWriteService.updatePlan(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Put('shares')
  async updateShares(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetSharesSchema }) body: BudgetShares,
  ) {
    const view = await this.budgetWriteService.updateShares(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Post('buckets')
  async createBucket(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetBucketCreateSchema }) body: BudgetBucketCreate,
  ) {
    const view = await this.budgetWriteService.createBucket(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Patch('buckets/:bucketId')
  async updateBucket(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('bucketId') bucketId: string,
    @Body({ schema: budgetBucketUpdateSchema }) body: BudgetBucketUpdate,
  ) {
    const view = await this.budgetWriteService.updateBucket(
      workspaceId,
      session.user.id,
      bucketId,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Delete('buckets/:bucketId')
  async deleteBucket(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('bucketId') bucketId: string,
  ) {
    const view = await this.budgetWriteService.deleteBucket(
      workspaceId,
      session.user.id,
      bucketId,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Put('income/:transactionId')
  async setIncome(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('transactionId') transactionId: string,
    @Query({ schema: budgetViewQuerySchema }) query: BudgetViewQuery,
    @Body({ schema: budgetIncomeUpdateSchema }) body: BudgetIncomeUpdate,
  ) {
    const view = await this.budgetWriteService.setIncome(
      workspaceId,
      session.user.id,
      transactionId,
      body.included,
      query.month,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Put('mapping/:categoryId')
  async setMapping(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('categoryId') categoryId: string,
    @Query({ schema: budgetViewQuerySchema }) query: BudgetViewQuery,
    @Body({ schema: budgetMappingUpdateSchema }) body: BudgetMappingUpdate,
  ) {
    const view = await this.budgetWriteService.setMapping(
      workspaceId,
      session.user.id,
      categoryId,
      body.bucketId,
      query.month,
    );
    return z.encode(budgetViewSchema, view);
  }

  @Post('cover')
  @HttpCode(HttpStatus.OK)
  async cover(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetCoverSchema }) body: BudgetCover,
  ) {
    const view = await this.budgetWriteService.cover(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetViewSchema, view);
  }
}
