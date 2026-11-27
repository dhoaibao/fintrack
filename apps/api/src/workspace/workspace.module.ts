import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceService } from './workspace.service.js';

@Module({
  imports: [WalletModule, CategoryModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService, WorkspaceGuard],
  exports: [WorkspaceService, WorkspaceGuard],
})
export class WorkspaceModule {}
