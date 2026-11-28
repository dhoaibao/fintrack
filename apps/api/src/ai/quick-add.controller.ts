import {
  parseQuickAddInputSchema,
  quickAddParseSchema,
  savedQuickAddSchema,
  saveQuickAddInputSchema,
  type ParseQuickAddInput,
  type SaveQuickAddInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { QuickAddRateLimitGuard } from './quick-add-rate-limit.guard.js';
import { QuickAddService } from './quick-add.service.js';

@Controller('workspaces/:workspaceId/quick-add/parses')
@UseGuards(WorkspaceGuard)
export class QuickAddController {
  constructor(private readonly quickAddService: QuickAddService) {}

  @Post()
  @UseGuards(QuickAddRateLimitGuard)
  async parse(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Body({ schema: parseQuickAddInputSchema }) body: ParseQuickAddInput,
  ) {
    const parse = await this.quickAddService.parse(
      workspaceId,
      session.user.id,
      body.text,
    );
    return z.encode(quickAddParseSchema, parse);
  }

  @Post(':parseId/save')
  async save(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('parseId') parseId: string,
    @Body({ schema: saveQuickAddInputSchema }) body: SaveQuickAddInput,
  ) {
    const transactions = await this.quickAddService.save(
      workspaceId,
      session.user.id,
      parseId,
      body,
    );
    return z.encode(savedQuickAddSchema, { transactions });
  }

  @Post(':parseId/undo')
  @HttpCode(HttpStatus.NO_CONTENT)
  async undo(
    @Param('workspaceId') workspaceId: string,
    @Param('parseId') parseId: string,
  ): Promise<void> {
    await this.quickAddService.undo(workspaceId, parseId);
  }
}
