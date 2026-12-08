import {
  createWorkspaceInputSchema,
  type CreateWorkspaceInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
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

  // Names no workspace, so WorkspaceGuard has nothing to check; the session
  // alone decides, as for the list (ADR-082).
  @Post()
  async create(
    @Session() session: UserSession,
    @Body({ schema: createWorkspaceInputSchema }) body: CreateWorkspaceInput,
  ) {
    return this.workspaceService.create(session.user.id, body);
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
