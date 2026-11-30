import { Module } from '@nestjs/common';
import { BudgetModule } from '../budget/budget.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { PlanningRunService } from './planning-run.service.js';
import { QueueService } from './queue.service.js';

// BudgetModule is imported as it is (ADR-033): its controllers and the
// workspace guard come along but serve nothing without an HTTP server, and no
// sign-in module is loaded. QueueService stays in this root module, so at
// shutdown pg-boss stops before the database pool ends.
@Module({
  imports: [DatabaseModule, BudgetModule],
  providers: [QueueService, PlanningRunService],
})
export class WorkerModule {}
