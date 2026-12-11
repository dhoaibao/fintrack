import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module.js';
import { GoalWalletsModule } from '../goal/goal-wallets.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { TransactionLedgerModule } from '../transaction/transaction-ledger.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { BudgetController } from './budget.controller.js';
import { BudgetService } from './budget.service.js';
import { BudgetWriteService } from './budget-write.service.js';
import { UserDirectoryModule } from '../auth/user-directory.module.js';

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    CategoryModule,
    TransactionModule,
    TransactionLedgerModule,
    WalletModule,
    GoalWalletsModule,
  ],
  controllers: [BudgetController],
  providers: [BudgetService, BudgetWriteService],
  exports: [BudgetService, BudgetWriteService],
})
export class BudgetModule {}
