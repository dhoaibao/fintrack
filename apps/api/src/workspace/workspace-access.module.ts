import { Module } from '@nestjs/common';
import { WorkspaceAccessService } from './workspace-access.service.js';
import { WorkspaceGuard } from './workspace.guard.js';

@Module({
  providers: [WorkspaceAccessService, WorkspaceGuard],
  exports: [WorkspaceAccessService, WorkspaceGuard],
})
export class WorkspaceAccessModule {}
