import { overviewSchema } from '@fintrack/shared';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { OverviewService } from './overview.service.js';

@Controller('workspaces/:workspaceId/overview')
@UseGuards(WorkspaceGuard)
export class OverviewController {
  constructor(private readonly overviewService: OverviewService) {}

  @Get()
  async get(@Param('workspaceId') workspaceId: string) {
    const overview = await this.overviewService.getOverview(workspaceId);
    return z.encode(overviewSchema, overview);
  }
}
