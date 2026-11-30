import { Module } from '@nestjs/common';
import { BudgetModule } from '../budget/budget.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { DebtModule } from '../debt/debt.module.js';
import { GoalModule } from '../goal/goal.module.js';
import { NotificationCenterModule } from '../notification/notification-center.module.js';
import { TransactionModule } from '../transaction/transaction.module.js';
import { PlanningRunService } from './planning-run.service.js';
import { QueueService } from './queue.service.js';

// The feature modules are imported as they are (ADR-033): their controllers and
// the workspace guard come along but serve nothing without an HTTP server, and
// no sign-in module is loaded. QueueService stays in this root module, so at
// shutdown pg-boss stops before the database pool ends.
@Module({
  imports: [
    DatabaseModule,
    BudgetModule,
    TransactionModule,
    GoalModule,
    DebtModule,
    NotificationCenterModule,
  ],
  providers: [QueueService, PlanningRunService],
})
export class WorkerModule {}
