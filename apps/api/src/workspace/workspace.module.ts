import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from './workspace-access.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { WorkspaceService } from './workspace.service.js';
import { UserDirectoryModule } from '../auth/user-directory.module.js';

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    WalletModule,
    CategoryModule,
  ],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
  exports: [WorkspaceService, WorkspaceAccessModule],
})
export class WorkspaceModule {}
