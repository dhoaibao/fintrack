import { Module } from '@nestjs/common';
import { UserDirectoryModule } from '../auth/user-directory.module.js';
import { BudgetModule } from '../budget/budget.module.js';
import { DebtModule } from '../debt/debt.module.js';
import { WorkspaceAccessModule } from '../workspace/workspace-access.module.js';
import { NotificationCenterService } from './notification-center.service.js';
import { NotificationController } from './notification.controller.js';
import { NotificationModule } from './notification.module.js';

// Apart from the email sender's module, which sign-in imports: that one must
// not pull the budget and the debts in with it.
@Module({
  imports: [
    WorkspaceAccessModule,
    BudgetModule,
    DebtModule,
    UserDirectoryModule,
    NotificationModule,
  ],
  controllers: [NotificationController],
  providers: [NotificationCenterService],
  exports: [NotificationCenterService],
})
export class NotificationCenterModule {}
