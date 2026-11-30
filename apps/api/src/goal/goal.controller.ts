import {
  createGoalInputSchema,
  goalContributionInputSchema,
  goalsViewSchema,
  updateGoalInputSchema,
  type CreateGoalInput,
  type GoalContributionInput,
  type UpdateGoalInput,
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
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { GoalService } from './goal.service.js';

/** Every write but the delete answers with the new view. */
@Controller('workspaces/:workspaceId/goals')
@UseGuards(WorkspaceGuard)
export class GoalController {
  constructor(private readonly goals: GoalService) {}

  @Get()
  async view(@Param('workspaceId') workspaceId: string) {
    return z.encode(goalsViewSchema, await this.goals.view(workspaceId));
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createGoalInputSchema }) body: CreateGoalInput,
  ) {
    const view = await this.goals.create(workspaceId, session.user.id, body);
    return z.encode(goalsViewSchema, view);
  }

  @Patch(':goalId')
  async update(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('goalId') goalId: string,
    @Body({ schema: updateGoalInputSchema }) body: UpdateGoalInput,
  ) {
    const view = await this.goals.update(
      workspaceId,
      session.user.id,
      goalId,
      body,
    );
    return z.encode(goalsViewSchema, view);
  }

  @Delete(':goalId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('goalId') goalId: string,
  ): Promise<void> {
    await this.goals.remove(workspaceId, session.user.id, goalId);
  }

  @Post(':goalId/contributions')
  async contribute(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('goalId') goalId: string,
    @Body({ schema: goalContributionInputSchema }) body: GoalContributionInput,
  ) {
    const view = await this.goals.contribute(
      workspaceId,
      session.user.id,
      goalId,
      body,
    );
    return z.encode(goalsViewSchema, view);
  }
}
