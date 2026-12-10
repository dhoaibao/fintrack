import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BudgetModule } from './budget/budget.module.js';
import { CategoryModule } from './category/category.module.js';
import { ErrorsModule } from './common/errors/errors.module.js';
import { DatabaseModule } from './database/database.module.js';
import { DebtModule } from './debt/debt.module.js';
import { GoalModule } from './goal/goal.module.js';
import { HealthController } from './health/health.controller.js';
import { InsightModule } from './insight/insight.module.js';
import { NotificationCenterModule } from './notification/notification-center.module.js';
import { TransactionModule } from './transaction/transaction.module.js';
import { WalletArchiveModule } from './wallet/wallet-archive.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { WorkspaceModule } from './workspace/workspace.module.js';

@Module({
  imports: [
    ErrorsModule,
    DatabaseModule,
    AuthModule,
    WorkspaceModule,
    WalletModule,
    CategoryModule,
    TransactionModule,
    InsightModule,
    BudgetModule,
    GoalModule,
    DebtModule,
    WalletArchiveModule,
    NotificationCenterModule,
    AiModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
