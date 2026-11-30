import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { BudgetWriteService } from '../budget/budget-write.service.js';
import { describeForLog } from '../common/errors/describe-for-log.js';
import { QueueService } from './queue.service.js';

export const PLANNING_QUEUE = 'planning-run';

const EVERY_HOUR = '0 * * * *';

/**
 * The scheduled run of the planning jobs (ADR-033). It runs every hour, and once
 * when the worker starts, so a machine that was off catches up.
 */
@Injectable()
export class PlanningRunService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PlanningRunService.name);

  constructor(
    private readonly queue: QueueService,
    private readonly budget: BudgetWriteService,
  ) {}

  // Bootstrap comes after every module init, so pg-boss has started by now.
  async onApplicationBootstrap() {
    const { boss } = this.queue;
    // One run at a time. A failed run is not retried: the next one is.
    await boss.createQueue(PLANNING_QUEUE, {
      policy: 'exclusive',
      retryLimit: 0,
    });
    await boss.schedule(PLANNING_QUEUE, EVERY_HOUR, null, { tz: 'UTC' });
    await boss.work(PLANNING_QUEUE, async () => {
      await this.run();
    });
    await boss.send(PLANNING_QUEUE);
    this.logger.log('planning run scheduled every hour');
  }

  /** Null when the search failed, which is logged here. */
  private async findWorkspaces(): Promise<string[] | null> {
    try {
      return await this.budget.workspacesWithPlan();
    } catch (error) {
      this.logger.error(
        `finding the workspaces failed: ${describeForLog(error)}`,
      );
      return null;
    }
  }

  /**
   * One workspace that fails does not stop the others. The error thrown at the
   * end marks the job as failed. pg-boss stores it, so it carries a count only,
   * and the log never carries an error message, which could hold money.
   */
  async run(): Promise<void> {
    const workspaceIds = await this.findWorkspaces();
    if (!workspaceIds) {
      // Thrown outside the catch: the original error must not reach pg-boss.
      throw new Error('The planning run could not find the workspaces');
    }

    let closed = 0;
    let failed = 0;
    for (const workspaceId of workspaceIds) {
      try {
        closed += await this.budget.closeDuePeriods(workspaceId);
      } catch (error) {
        failed += 1;
        this.logger.error(
          `budget close failed for workspace ${workspaceId}: ${describeForLog(error)}`,
        );
      }
    }

    if (closed > 0) this.logger.log(`closed ${closed} budget period(s)`);
    if (failed > 0) {
      throw new Error(`The planning run failed for ${failed} workspace(s)`);
    }
  }
}
