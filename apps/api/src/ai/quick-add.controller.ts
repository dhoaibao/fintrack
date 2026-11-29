import {
  confirmPendingItemInputSchema,
  pendingItemsResponseSchema,
  parseQuickAddInputSchema,
  quickAddFiguresSchema,
  quickAddParseSchema,
  savedQuickAddSchema,
  saveQuickAddInputSchema,
  type ParseQuickAddInput,
  type SaveQuickAddInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { QuickAddRateLimitGuard } from './quick-add-rate-limit.guard.js';
import { QuickAddService } from './quick-add.service.js';

/** The position of an item in a parse: plain decimal digits, and nothing else. */
function itemIndex(raw: string): number {
  if (!/^(0|[1-9][0-9]?)$/.test(raw)) throw new NotFoundException();
  return Number(raw);
}

@Controller('workspaces/:workspaceId/quick-add/parses')
@UseGuards(WorkspaceGuard)
export class QuickAddController {
  constructor(private readonly quickAddService: QuickAddService) {}

  @Get('figures')
  async figures(@Param('workspaceId') workspaceId: string) {
    const figures = await this.quickAddService.figures(workspaceId);
    return z.encode(quickAddFiguresSchema, figures);
  }

  @Get('pending')
  async pending(@Param('workspaceId') workspaceId: string) {
    return z.encode(pendingItemsResponseSchema, {
      items: await this.quickAddService.listPending(workspaceId),
    });
  }

  @Post(':parseId/pending/:index/confirm')
  async confirm(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('parseId') parseId: string,
    @Param('index') index: string,
    @Body({ schema: confirmPendingItemInputSchema })
    body: z.output<typeof confirmPendingItemInputSchema>,
  ) {
    const transactions = await this.quickAddService.resolvePending(
      workspaceId,
      session.user.id,
      parseId,
      itemIndex(index),
      body,
    );
    return z.encode(savedQuickAddSchema, { transactions });
  }

  @Delete(':parseId/pending/:index')
  @HttpCode(HttpStatus.NO_CONTENT)
  async discard(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('parseId') parseId: string,
    @Param('index') index: string,
  ) {
    await this.quickAddService.resolvePending(
      workspaceId,
      session.user.id,
      parseId,
      itemIndex(index),
    );
  }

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
