import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { QuickAddRateLimitGuard } from './quick-add-rate-limit.guard.js';
import { QuickAddController } from './quick-add.controller.js';
import { QuickAddService } from './quick-add.service.js';

@Module({
  imports: [
    WorkspaceAccessModule,
    WalletModule,
    CategoryModule,
    TransactionModule,
  ],
  controllers: [QuickAddController],
  providers: [QuickAddService, QuickAddRateLimitGuard],
})
export class AiModule {}
