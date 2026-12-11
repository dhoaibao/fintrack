import { Module } from '@nestjs/common';
import { BudgetModule } from '../budget/budget.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { GoalController } from './goal.controller.js';
import { GoalService } from './goal.service.js';
import { UserDirectoryModule } from '../auth/user-directory.module.js';

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    WalletModule,
    TransactionModule,
    BudgetModule,
  ],
  controllers: [GoalController],
  providers: [GoalService],
  exports: [GoalService],
})
export class GoalModule {}
