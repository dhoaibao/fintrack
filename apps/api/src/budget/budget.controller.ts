import {
  budgetAutomationSchema,
  budgetAutomationUpdateSchema,
  budgetBucketCreateSchema,
  budgetBucketUpdateSchema,
  budgetCloseSchema,
  budgetCoverSchema,
  budgetLeftoverMoveSchema,
  budgetMappingUpdateSchema,
  budgetPlanUpdateSchema,
  budgetSetupSchema,
  budgetSharesSchema,
  budgetStartDayChangeSchema,
  budgetViewQuerySchema,
  budgetViewSchema,
  type BudgetAutomationUpdate,
  type BudgetBucketCreate,
  type BudgetBucketUpdate,
  type BudgetClose,
  type BudgetCover,
  type BudgetLeftoverMove,
  type BudgetMappingUpdate,
  type BudgetPlanUpdate,
  type BudgetSetup,
  type BudgetShares,
  type BudgetStartDayChange,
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
      periodStart: query.periodStart,
      language: await this.users.languageOf(session.user.id),
    });
    return z.encode(budgetViewSchema, view);
  }

  @Get('automation')
  async automation(@Param('workspaceId') workspaceId: string) {
    return z.encode(
      budgetAutomationSchema,
      await this.budgetService.getAutomation(workspaceId),
    );
  }

  @Patch('automation')
  async updateAutomation(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetAutomationUpdateSchema })
    body: BudgetAutomationUpdate,
  ) {
    const automation = await this.budgetWriteService.updateAutomation(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetAutomationSchema, automation);
  }

  @Post('leftover')
  @HttpCode(HttpStatus.OK)
  async moveLeftover(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetLeftoverMoveSchema }) body: BudgetLeftoverMove,
  ) {
    const automation = await this.budgetWriteService.moveLeftover(
      workspaceId,
      session.user.id,
      body,
    );
    return z.encode(budgetAutomationSchema, automation);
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

  @Post('start-day')
  @HttpCode(HttpStatus.OK)
  async changeStartDay(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetStartDayChangeSchema }) body: BudgetStartDayChange,
  ) {
    const view = await this.budgetWriteService.changeStartDay(
      workspaceId,
      session.user.id,
      body.startDay,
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

  @Put('mapping/:categoryId')
  async setMapping(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('categoryId') categoryId: string,
    @Body({ schema: budgetMappingUpdateSchema }) body: BudgetMappingUpdate,
  ) {
    const view = await this.budgetWriteService.setMapping(
      workspaceId,
      session.user.id,
      categoryId,
      body.bucketId,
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

  @Post('close')
  @HttpCode(HttpStatus.OK)
  async close(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: budgetCloseSchema }) body: BudgetClose,
  ) {
    const view = await this.budgetWriteService.close(
      workspaceId,
      session.user.id,
      body.periodStart,
    );
    return z.encode(budgetViewSchema, view);
  }
}
