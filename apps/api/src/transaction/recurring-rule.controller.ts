import {
  createRecurringRuleInputSchema,
  recurringRuleListSchema,
  recurringRuleSchema,
  updateRecurringRuleInputSchema,
  type CreateRecurringRuleInput,
  type UpdateRecurringRuleInput,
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
import { RecurringRuleService } from './recurring-rule.service.js';

@Controller('workspaces/:workspaceId/recurring-rules')
@UseGuards(WorkspaceGuard)
export class RecurringRuleController {
  constructor(private readonly rules: RecurringRuleService) {}

  @Get()
  async list(@Param('workspaceId') workspaceId: string) {
    const rules = await this.rules.list(workspaceId);
    return z.encode(recurringRuleListSchema, { rules });
  }

  @Post()
  async create(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: createRecurringRuleInputSchema })
    body: CreateRecurringRuleInput,
  ) {
    const rule = await this.rules.create(workspaceId, session.user.id, body);
    return z.encode(recurringRuleSchema, rule);
  }

  @Patch(':ruleId')
  async update(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('ruleId') ruleId: string,
    @Body({ schema: updateRecurringRuleInputSchema })
    body: UpdateRecurringRuleInput,
  ) {
    const rule = await this.rules.update(
      workspaceId,
      session.user.id,
      ruleId,
      body,
    );
    return z.encode(recurringRuleSchema, rule);
  }

  @Post(':ruleId/pause')
  @HttpCode(HttpStatus.OK)
  async pause(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('ruleId') ruleId: string,
  ) {
    const rule = await this.rules.pause(workspaceId, session.user.id, ruleId);
    return z.encode(recurringRuleSchema, rule);
  }

  @Post(':ruleId/resume')
  @HttpCode(HttpStatus.OK)
  async resume(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('ruleId') ruleId: string,
  ) {
    const rule = await this.rules.resume(workspaceId, session.user.id, ruleId);
    return z.encode(recurringRuleSchema, rule);
  }

  @Delete(':ruleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('ruleId') ruleId: string,
  ): Promise<void> {
    await this.rules.remove(workspaceId, session.user.id, ruleId);
  }
}
