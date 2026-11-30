import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { BudgetWriteService } from '../budget/budget-write.service.js';
import { describeForLog } from '../common/errors/describe-for-log.js';
import { GoalService } from '../goal/goal.service.js';
import { RecurringRuleService } from '../transaction/recurring-rule.service.js';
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
    private readonly recurringRules: RecurringRuleService,
    private readonly goals: GoalService,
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
    // Null when a run is already queued or active. After a hard crash that can
    // be an orphaned one, until pg-boss expires it.
    if ((await boss.send(PLANNING_QUEUE)) === null) {
      this.logger.log(
        'the start-up run was skipped: a run is already queued or active',
      );
    }
    this.logger.log('planning run scheduled every hour');
  }

  /** Null when the search failed, which is logged here. */
  private async findWorkspaces(): Promise<string[] | null> {
    try {
      const found = await Promise.all([
        this.recurringRules.workspacesWithDueRules(),
        this.goals.workspacesWithDueContributions(),
        this.budget.workspacesWithPlan(),
      ]);
      return [...new Set(found.flat())].sort();
    } catch (error) {
      this.logger.error(
        `finding the workspaces failed: ${describeForLog(error)}`,
      );
      return null;
    }
  }

  /** False when the workspace or one of its rules failed, which is logged. */
  private async createDue(
    workspaceId: string,
    totals: { created: number },
  ): Promise<boolean> {
    try {
      const result = await this.recurringRules.createDue(workspaceId);
      totals.created += result.created;
      for (const ruleId of result.pausedRuleIds) {
        this.logger.warn(
          `paused recurring rule ${ruleId} of workspace ${workspaceId}`,
        );
      }
      for (const { ruleId, error } of result.failures) {
        this.logger.error(
          `recurring creation failed for rule ${ruleId} of workspace ${workspaceId}: ${describeForLog(error)}`,
        );
      }
      return result.failures.length === 0;
    } catch (error) {
      this.logger.error(
        `recurring creation failed for workspace ${workspaceId}: ${describeForLog(error)}`,
      );
      return false;
    }
  }

  /** False when the workspace or one of its goals failed, which is logged. */
  private async contributeDue(
    workspaceId: string,
    totals: { contributed: number },
  ): Promise<boolean> {
    try {
      const result = await this.goals.contributeDue(workspaceId);
      totals.contributed += result.created;
      for (const { goalId, error } of result.failures) {
        this.logger.error(
          `goal contribution failed for goal ${goalId} of workspace ${workspaceId}: ${describeForLog(error)}`,
        );
      }
      return result.failures.length === 0;
    } catch (error) {
      this.logger.error(
        `goal contribution failed for workspace ${workspaceId}: ${describeForLog(error)}`,
      );
      return false;
    }
  }

  private async closeDue(
    workspaceId: string,
    totals: { closed: number },
  ): Promise<boolean> {
    try {
      totals.closed += await this.budget.closeDuePeriods(workspaceId);
      return true;
    } catch (error) {
      this.logger.error(
        `budget close failed for workspace ${workspaceId}: ${describeForLog(error)}`,
      );
      return false;
    }
  }

  /**
   * In each workspace the due transactions, then the goal contributions, are
   * created before its periods are closed (ADR-036). A close does not wait for a
   * contribution, which is not spending. One workspace that fails does not stop
   * the others. The error thrown
   * at the end marks the job as failed. pg-boss stores it, so it carries a
   * count only, and the log never carries an error message, which could hold
   * money.
   */
  async run(): Promise<void> {
    const workspaceIds = await this.findWorkspaces();
    if (!workspaceIds) {
      // Thrown outside the catch: the original error must not reach pg-boss.
      throw new Error('The planning run could not find the workspaces');
    }

    const totals = { created: 0, contributed: 0, closed: 0 };
    let failed = 0;
    for (const workspaceId of workspaceIds) {
      const created = await this.createDue(workspaceId, totals);
      const contributed = await this.contributeDue(workspaceId, totals);
      // Safe after a failure too: a period waits for the dates still owed.
      const closed = await this.closeDue(workspaceId, totals);
      if (!created || !contributed || !closed) failed += 1;
    }

    if (totals.created > 0) {
      this.logger.log(`created ${totals.created} recurring transaction(s)`);
    }
    if (totals.contributed > 0) {
      this.logger.log(`made ${totals.contributed} goal contribution(s)`);
    }
    if (totals.closed > 0) {
      this.logger.log(`closed ${totals.closed} budget period(s)`);
    }
    if (failed > 0) {
      throw new Error(`The planning run failed for ${failed} workspace(s)`);
    }
  }
}
