import { Module } from '@nestjs/common';
import { UserDirectoryModule } from '../auth/user-directory.module.js';
import { BudgetModule } from '../budget/budget.module.js';
import { CategoryModule } from '../category/category.module.js';
import { DebtModule } from '../debt/debt.module.js';
import { GoalModule } from '../goal/goal.module.js';
import { TransactionLedgerModule } from '../transaction/transaction-ledger.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { InsightsService } from './insights.service.js';
import { OverviewController } from './overview.controller.js';
import { OverviewService } from './overview.service.js';

@Module({
  imports: [
    UserDirectoryModule,
    WorkspaceAccessModule,
    WalletModule,
    TransactionModule,
    TransactionLedgerModule,
    CategoryModule,
    BudgetModule,
    GoalModule,
    DebtModule,
  ],
  controllers: [OverviewController],
  providers: [OverviewService, InsightsService],
})
export class InsightModule {}
