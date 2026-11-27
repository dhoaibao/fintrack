import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceService } from './workspace.service.js';

@Controller('workspaces')
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get()
  async list(@Session() session: UserSession) {
    const items = await this.workspaceService.listForUserWithEnsure(
      session.user.id,
    );
    return { workspaces: items };
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceGuard)
  async getOne(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    const workspace = await this.workspaceService.getForMember(
      session.user.id,
      workspaceId,
    );
    if (!workspace) {
      throw new ForbiddenException();
    }
    return workspace;
  }
}
