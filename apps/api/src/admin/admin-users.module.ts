import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { UserAccountsModule } from '../auth/user-accounts.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { AdminUsersService } from './admin-users.service.js';

// No HTTP here, so that the first-admin command can load it.
@Module({
  imports: [AuditModule, UserAccountsModule, WorkspaceAccessModule],
  providers: [AdminUsersService],
  exports: [AdminUsersService, UserAccountsModule],
})
export class AdminUsersModule {}
