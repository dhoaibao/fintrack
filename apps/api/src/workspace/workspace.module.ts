import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from './workspace-access.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { WorkspaceService } from './workspace.service.js';

@Module({
  imports: [WorkspaceAccessModule, WalletModule, CategoryModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
  exports: [WorkspaceService, WorkspaceAccessModule],
})
export class WorkspaceModule {}
