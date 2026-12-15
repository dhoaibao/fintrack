import {
  gettingStartedSchema,
  overviewInsightsSchema,
  overviewSchema,
} from '@fintrack/shared';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { UserDirectoryService } from '../auth/user-directory.service.js';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { InsightsService } from './insights.service.js';
import { OverviewService } from './overview.service.js';

@Controller('workspaces/:workspaceId/overview')
@UseGuards(WorkspaceGuard)
export class OverviewController {
  constructor(
    private readonly overviewService: OverviewService,
    private readonly insightsService: InsightsService,
    private readonly users: UserDirectoryService,
  ) {}

  @Get()
  async get(@Param('workspaceId') workspaceId: string) {
    const overview = await this.overviewService.getOverview(workspaceId);
    return z.encode(overviewSchema, overview);
  }

  @Get('getting-started')
  async gettingStarted(@Param('workspaceId') workspaceId: string) {
    return z.encode(
      gettingStartedSchema,
      await this.overviewService.getGettingStarted(workspaceId),
    );
  }

  @Get('insights')
  async insights(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    return z.encode(
      overviewInsightsSchema,
      await this.insightsService.insights(
        workspaceId,
        await this.users.languageOf(session.user.id),
      ),
    );
  }
}
