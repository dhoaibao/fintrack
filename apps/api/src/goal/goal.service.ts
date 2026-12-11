import {
  EMERGENCY_PERIODS,
  emergencyAverage,
  emergencyTarget,
  followingContributionOn,
  goalPercent,
  goalStatus,
  idSchema,
  monthOf,
  monthsBetween,
  neededPerMonth,
  nextContributionOn,
  projectedMonth,
  runwayTenths,
  type CreateGoalInput,
  type Goal,
  type GoalAutoInput,
  type GoalContributionInput,
  type GoalsView,
  type GoalTransfer,
  type UpdateGoalInput,
  SYSTEM_NAMES,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  sql,
} from 'drizzle-orm';
import { BudgetService } from '../budget/budget.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WALLET_ARCHIVED, WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { goalContributions, goals } from './goal.schema.js';
import { UserDirectoryService } from '../auth/user-directory.service.js';

type GoalRow = typeof goals.$inferSelect;

const RECENT_TRANSFERS = 10;

/** The most due dates that one run handles for one goal. The next goes on. */
export const CONTRIBUTION_CATCH_UP_LIMIT = 12;

/** What one run did with the due goals of a workspace. */
export interface ContributionResult {
  created: number;
  /** The goals left as they were, to be tried again by the next run. */
  failures: { goalId: string; error: unknown }[];
}

/** A goal that still owes a contribution date. */
function isContributing() {
  return and(isNotNull(goals.nextContributionOn), isNull(goals.deletedAt));
}

/** The goals that contribute from one wallet by themselves. */
function contributesFrom(workspaceId: string, walletId: string) {
  return and(
    eq(goals.workspaceId, idSchema.parse(workspaceId)),
    eq(goals.autoWalletId, idSchema.parse(walletId)),
    isContributing(),
  );
}

/**
 * The latest day that it can be in any timezone, as SQL: the day after the UTC
 * day. A goal that owes a later date is due nowhere.
 */
const LATEST_LOCAL_DAY = sql`(now() at time zone 'UTC')::date + 1`;

function invalid(path: string[], message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path, message }],
  );
}

function conflict(message: string): AppError {
  return new AppError('CONFLICT', HttpStatus.CONFLICT, message);
}

function isUniqueViolation(error: unknown): boolean {
  const direct = (error as { code?: unknown } | null)?.code;
  const wrapped = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return direct === '23505' || wrapped === '23505';
}

/** The figures of one goal, from what it has saved (ADR-036). */
function toGoal(
  row: GoalRow,
  saved: bigint,
  average: bigint | null,
  today: string,
): Goal {
  const auto =
    row.autoAmount === null || row.autoDay === null || !row.autoWalletId
      ? null
      : {
          amount: row.autoAmount,
          day: row.autoDay,
          walletId: row.autoWalletId,
          enabled: row.nextContributionOn !== null,
          nextOn: row.nextContributionOn,
        };
  const monthly = auto?.enabled ? auto.amount : null;
  const base = {
    id: row.id,
    kind: row.kind,
    name: row.name,
    icon: row.icon,
    walletId: row.walletId,
    saved,
    months: row.months,
    auto,
  };

  if (row.kind === 'emergency') {
    const target =
      average === null ? null : emergencyTarget(average, row.months!);
    return {
      ...base,
      target,
      deadline: null,
      percent: target === null ? null : goalPercent(saved, target),
      neededPerMonth: null,
      status: null,
      projectedMonth:
        target === null
          ? null
          : projectedMonth(saved, target, monthly, row.nextContributionOn),
      monthsLate: null,
      runwayTenths: average === null ? null : runwayTenths(saved, average),
    };
  }

  const target = row.target!;
  const deadline = monthOf(row.deadline!);
  const needed = neededPerMonth(saved, target, deadline, today);
  const projected = projectedMonth(
    saved,
    target,
    monthly,
    row.nextContributionOn,
  );
  return {
    ...base,
    target,
    deadline,
    percent: goalPercent(saved, target),
    neededPerMonth: needed,
    status: goalStatus(saved, target, needed, monthly),
    projectedMonth: projected,
    monthsLate:
      projected === null
        ? null
        : Math.max(0, monthsBetween(deadline, projected)),
    runwayTenths: null,
  };
}

/**
 * Goals and the emergency fund (ADR-036): the owner writes them and moves money,
 * members read. A goal holds no money of its own; what it has saved is the
 * balance of its wallet. A write locks the goal's row, as the contribution job
 * does, so neither works from a goal that the other is changing.
 */
@Injectable()
export class GoalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly walletService: WalletService,
    private readonly transactionService: TransactionService,
    private readonly budgetService: BudgetService,
    private readonly users: UserDirectoryService,
  ) {}

  private async requireOwner(workspaceId: string, userId: string) {
    if (!(await this.workspaceAccess.isOwner(userId, workspaceId))) {
      throw new AppError(
        'FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Only the owner may change goals',
      );
    }
  }

  /** The day in the workspace, by the clock of this statement. */
  private async todayIn(reader: Db | Tx, timezone: string): Promise<string> {
    const result = await reader.execute(sql`
      select to_char(statement_timestamp() at time zone ${timezone}, 'YYYY-MM-DD') as today
    `);
    const row = result.rows[0] as { today: string } | undefined;
    if (!row) throw new Error('Failed to read the workspace day');
    return row.today;
  }

  /** The goal, locked until the transaction ends. A deleted one is gone. */
  private async lockGoal(
    tx: Tx,
    workspaceId: string,
    goalId: string,
  ): Promise<GoalRow> {
    const id = idSchema.safeParse(goalId);
    if (!id.success) throw new NotFoundException();
    const [row] = await tx
      .select()
      .from(goals)
      .where(
        and(
          eq(goals.workspaceId, workspaceId),
          eq(goals.id, id.data),
          isNull(goals.deletedAt),
        ),
      )
      .for('update');
    if (!row) throw new NotFoundException();
    return row;
  }

  private async save(
    tx: Tx,
    row: GoalRow,
    values: Partial<typeof goals.$inferInsert>,
  ): Promise<void> {
    await tx
      .update(goals)
      .set(values)
      .where(and(eq(goals.workspaceId, row.workspaceId), eq(goals.id, row.id)));
  }

  /** The latest due date of the goal that has its contribution. */
  private async lastDueOn(
    tx: Tx,
    workspaceId: string,
    goalId: string,
  ): Promise<string | null> {
    const [row] = await tx
      .select({ date: max(goalContributions.dueOn) })
      .from(goalContributions)
      .where(
        and(
          eq(goalContributions.workspaceId, workspaceId),
          eq(goalContributions.goalId, goalId),
        ),
      );
    return row?.date ?? null;
  }

  /** The columns of an auto-contribution, after its source wallet is checked. */
  private async autoValues(
    tx: Tx,
    workspaceId: string,
    auto: GoalAutoInput,
    goalWalletId: string | null,
    nextOn: () => string | Promise<string>,
    /** The source that the goal already holds, which may stay while off. */
    keptWalletId: string | null = null,
  ) {
    const named = await this.walletService.findForWrite(
      workspaceId,
      [auto.walletId],
      tx,
    );
    const wallet = named.get(auto.walletId);
    if (!wallet) {
      throw invalid(['auto', 'walletId'], 'Wallet does not exist in workspace');
    }
    if (wallet.archived && (auto.enabled || auto.walletId !== keptWalletId)) {
      throw invalid(['auto', 'walletId'], WALLET_ARCHIVED);
    }
    if (wallet.type === 'credit') {
      throw invalid(['auto', 'walletId'], 'A credit card cannot be the source');
    }
    if (auto.walletId === goalWalletId) {
      throw invalid(
        ['auto', 'walletId'],
        'The goal wallet cannot be the source',
      );
    }
    return {
      autoAmount: auto.amount,
      autoDay: auto.day,
      autoWalletId: auto.walletId,
      nextContributionOn: auto.enabled ? await nextOn() : null,
    };
  }

  async view(workspaceId: string): Promise<GoalsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const today = await this.todayIn(this.db, timezone);

    const [rows, wallets, periods] = await Promise.all([
      this.db
        .select()
        .from(goals)
        .where(
          and(eq(goals.workspaceId, validWorkspaceId), isNull(goals.deletedAt)),
        )
        .orderBy(asc(goals.createdAt), asc(goals.id)),
      this.walletService.listWithBalances(validWorkspaceId),
      this.workspaceAccess.getCreatedDay(validWorkspaceId).then((since) =>
        this.budgetService.recentPeriodSpending(validWorkspaceId, {
          today,
          since,
          count: EMERGENCY_PERIODS,
        }),
      ),
    ]);
    const average = emergencyAverage(periods.map((period) => period.spent));
    const balances = new Map(
      wallets.map((wallet) => [wallet.id, wallet.balance]),
    );
    const all = rows.map((row) =>
      toGoal(row, balances.get(row.walletId) ?? 0n, average, today),
    );
    const contributing = all.filter((goal) => goal.auto?.enabled);

    return {
      emergency: all.find((goal) => goal.kind === 'emergency') ?? null,
      goals: all.filter((goal) => goal.kind === 'sinking'),
      totals: {
        saved: all.reduce((sum, goal) => sum + goal.saved, 0n),
        count: all.length,
        autoMonthly: contributing.reduce(
          (sum, goal) => sum + goal.auto!.amount,
          0n,
        ),
        autoCount: contributing.length,
      },
      basis: { periods, average },
      recent: await this.recentTransfers(validWorkspaceId, rows),
    };
  }

  /** A transfer between two goal wallets counts for the one it goes into. */
  private async recentTransfers(
    workspaceId: string,
    rows: readonly GoalRow[],
  ): Promise<GoalTransfer[]> {
    const goalByWallet = new Map(rows.map((row) => [row.walletId, row.id]));
    const transfers = await this.transactionService.listLatestTransfersOf(
      workspaceId,
      [...goalByWallet.keys()],
      RECENT_TRANSFERS,
    );
    if (transfers.length === 0) return [];
    const automatic = await this.db
      .select({ transactionId: goalContributions.transactionId })
      .from(goalContributions)
      .where(
        and(
          eq(goalContributions.workspaceId, workspaceId),
          inArray(
            goalContributions.transactionId,
            transfers.map((transfer) => transfer.id),
          ),
        ),
      );
    const isAutomatic = new Set(automatic.map((row) => row.transactionId));

    return transfers.map((transfer) => {
      const into = goalByWallet.get(transfer.toWalletId);
      return {
        transactionId: transfer.id,
        goalId: into ?? goalByWallet.get(transfer.walletId)!,
        kind: !into
          ? 'withdraw'
          : isAutomatic.has(transfer.id)
            ? 'auto'
            : 'manual',
        amount: transfer.amount,
        otherWalletId: into ? transfer.walletId : transfer.toWalletId,
        occurredAt: transfer.occurredAt.toISOString(),
      };
    });
  }

  async create(
    workspaceId: string,
    userId: string,
    input: CreateGoalInput,
  ): Promise<GoalsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const language = await this.users.languageOf(userId);

    try {
      await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
        const today = await this.todayIn(tx, timezone);
        if (input.kind === 'sinking' && input.deadline < monthOf(today)) {
          throw invalid(['deadline'], 'The deadline is in the past');
        }
        if (input.kind === 'emergency') {
          const [existing] = await tx
            .select({ id: goals.id })
            .from(goals)
            .where(
              and(
                eq(goals.workspaceId, validWorkspaceId),
                eq(goals.kind, 'emergency'),
                isNull(goals.deletedAt),
              ),
            );
          if (existing) throw conflict('The emergency fund already exists');
        }

        const walletId = await this.goalWallet(tx, validWorkspaceId, input);
        const auto = input.auto
          ? await this.autoValues(
              tx,
              validWorkspaceId,
              input.auto,
              walletId,
              () => nextContributionOn(input.auto!.day, today, null),
            )
          : {};

        await tx.insert(goals).values({
          workspaceId: validWorkspaceId,
          kind: input.kind,
          ...(input.kind === 'sinking'
            ? {
                name: input.name,
                icon: input.icon,
                target: input.target,
                deadline: `${input.deadline}-01`,
              }
            : {
                name: SYSTEM_NAMES.emergencyFund[language],
                months: input.months,
              }),
          walletId,
          ...auto,
          createdBy: userId,
        });
      });
    } catch (error) {
      // Another request took the wallet or the fund first.
      if (isUniqueViolation(error)) {
        throw conflict('The wallet or the fund is already taken');
      }
      throw error;
    }
    return this.view(validWorkspaceId);
  }

  /** The wallet of a new goal: a free one that is not a card, or a new one. */
  private async goalWallet(
    tx: Tx,
    workspaceId: string,
    input: CreateGoalInput,
  ): Promise<string> {
    if (input.newWallet) {
      return this.walletService.createIn(tx, workspaceId, input.newWallet);
    }
    const walletId = input.walletId!;
    const named = await this.walletService.findForWrite(
      workspaceId,
      [walletId],
      tx,
    );
    const wallet = named.get(walletId);
    if (!wallet) {
      throw invalid(['walletId'], 'Wallet does not exist in workspace');
    }
    if (wallet.archived) throw invalid(['walletId'], WALLET_ARCHIVED);
    if (wallet.type === 'credit') {
      throw invalid(['walletId'], 'A credit card cannot hold a goal');
    }
    const [taken] = await tx
      .select({ id: goals.id })
      .from(goals)
      .where(
        and(
          eq(goals.workspaceId, workspaceId),
          eq(goals.walletId, walletId),
          isNull(goals.deletedAt),
        ),
      );
    if (taken) throw conflict('Another goal uses this wallet');
    return walletId;
  }

  async update(
    workspaceId: string,
    userId: string,
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockGoal(tx, validWorkspaceId, goalId);
      const today = await this.todayIn(tx, timezone);
      const foreign =
        row.kind === 'emergency'
          ? (['name', 'icon', 'target', 'deadline'] as const)
          : (['months'] as const);
      for (const field of foreign) {
        if (input[field] !== undefined) {
          throw invalid([field], 'This goal has no such field');
        }
      }
      if (
        input.deadline !== undefined &&
        input.deadline !== monthOf(row.deadline!) &&
        input.deadline < monthOf(today)
      ) {
        throw invalid(['deadline'], 'The deadline is in the past');
      }

      const auto =
        input.auto === undefined
          ? {}
          : input.auto === null
            ? {
                autoAmount: null,
                autoDay: null,
                autoWalletId: null,
                nextContributionOn: null,
              }
            : await this.autoValues(
                tx,
                row.workspaceId,
                input.auto,
                row.walletId,
                async () =>
                  // A goal that stays on its day keeps the dates it still owes.
                  row.nextContributionOn !== null &&
                  row.autoDay === input.auto!.day
                    ? row.nextContributionOn
                    : nextContributionOn(
                        input.auto!.day,
                        today,
                        await this.lastDueOn(tx, row.workspaceId, row.id),
                      ),
                row.autoWalletId,
              );

      await this.save(tx, row, {
        name: input.name ?? row.name,
        icon: input.icon ?? row.icon,
        target: input.target ?? row.target,
        deadline:
          input.deadline === undefined ? row.deadline : `${input.deadline}-01`,
        months: input.months ?? row.months,
        ...auto,
      });
    });
    return this.view(validWorkspaceId);
  }

  /** A soft delete: the wallet and every transaction stay. */
  async remove(
    workspaceId: string,
    userId: string,
    goalId: string,
  ): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockGoal(tx, validWorkspaceId, goalId);
      await this.save(tx, row, {
        deletedAt: new Date(),
        nextContributionOn: null,
      });
    });
  }

  /** Whether a live goal holds its money in the wallet. */
  async holdsGoal(
    reader: Db | Tx,
    workspaceId: string,
    walletId: string,
  ): Promise<boolean> {
    const [row] = await reader
      .select({ id: goals.id })
      .from(goals)
      .where(
        and(
          eq(goals.workspaceId, idSchema.parse(workspaceId)),
          eq(goals.walletId, idSchema.parse(walletId)),
          isNull(goals.deletedAt),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  /**
   * How many goals contribute from the wallet by themselves. With `lock`, their
   * rows are held FOR UPDATE until `reader` ends.
   */
  async countAutoFrom(
    reader: Db | Tx,
    workspaceId: string,
    walletId: string,
    lock = false,
  ): Promise<number> {
    const query = reader
      .select({ id: goals.id })
      .from(goals)
      .where(contributesFrom(workspaceId, walletId))
      .orderBy(asc(goals.id));
    return (await (lock ? query.for('update') : query)).length;
  }

  /**
   * Turns off the automatic contribution of every goal that takes from the
   * wallet, keeping its amount, day, and source, and returns how many.
   */
  async stopAutoFrom(
    tx: Tx,
    workspaceId: string,
    walletId: string,
  ): Promise<number> {
    const stopped = await tx
      .update(goals)
      .set({ nextContributionOn: null })
      .where(contributesFrom(workspaceId, walletId))
      .returning({ id: goals.id });
    return stopped.length;
  }

  /** Adds to a goal or takes from it, as one transfer dated now. */
  async contribute(
    workspaceId: string,
    userId: string,
    goalId: string,
    input: GoalContributionInput,
  ): Promise<GoalsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockGoal(tx, validWorkspaceId, goalId);
      const named = await this.walletService.findForWrite(
        row.workspaceId,
        [input.walletId],
        tx,
      );
      const wallet = named.get(input.walletId);
      if (!wallet) {
        throw invalid(['walletId'], 'Wallet does not exist in workspace');
      }
      if (wallet.archived) throw invalid(['walletId'], WALLET_ARCHIVED);
      if (input.walletId === row.walletId) {
        throw invalid(['walletId'], 'Pick a wallet other than the goal wallet');
      }
      const adds = input.direction === 'in';
      if (adds && wallet.type === 'credit') {
        throw invalid(['walletId'], 'A credit card cannot be the source');
      }
      if (!adds) {
        const saved = await this.walletService.balanceOf(
          row.workspaceId,
          row.walletId,
          tx,
        );
        if (input.amount > saved) {
          throw invalid(['amount'], 'The goal holds less than this amount');
        }
      }
      await this.transactionService.createGoalTransfer(tx, row.workspaceId, {
        amount: input.amount,
        walletId: adds ? input.walletId : row.walletId,
        toWalletId: adds ? row.walletId : input.walletId,
      });
    });
    return this.view(validWorkspaceId);
  }

  /**
   * The workspaces where a contribution may be due. This is the module's one
   * query across workspaces (ADR-034, ADR-036): it selects ids and nothing else,
   * and `contributeDue` then judges each workspace by its own day.
   */
  async workspacesWithDueContributions(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ workspaceId: goals.workspaceId })
      .from(goals)
      .where(
        and(isContributing(), lte(goals.nextContributionOn, LATEST_LOCAL_DAY)),
      );
    return rows.map((row) => row.workspaceId);
  }

  /**
   * Handles the dates that the goals of a workspace owe up to its own today, at
   * most `limit` for each goal. A goal that fails does not stop the others.
   */
  async contributeDue(
    workspaceId: string,
    limit: number = CONTRIBUTION_CATCH_UP_LIMIT,
  ): Promise<ContributionResult> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const result: ContributionResult = { created: 0, failures: [] };
    const candidates = await this.db
      .select({ id: goals.id })
      .from(goals)
      .where(
        and(
          eq(goals.workspaceId, validWorkspaceId),
          isContributing(),
          lte(goals.nextContributionOn, LATEST_LOCAL_DAY),
        ),
      )
      .orderBy(asc(goals.createdAt), asc(goals.id));
    if (candidates.length === 0) return result;
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    for (const { id } of candidates) {
      try {
        for (let dates = 0; dates < limit; dates += 1) {
          const outcome = await this.contributeNextDate(
            validWorkspaceId,
            id,
            timezone,
          );
          if (outcome === 'created') result.created += 1;
          if (outcome === 'not_due') break;
        }
      } catch (error) {
        result.failures.push({ goalId: id, error });
      }
    }
    return result;
  }

  /**
   * One due date of one goal: the transfer, its row, and the move to the next
   * date commit together, under the lock of the goal's row. `passed` is a date
   * that makes no transfer: it has its row already, or the goal is reached.
   */
  private async contributeNextDate(
    workspaceId: string,
    goalId: string,
    timezone: string,
  ): Promise<'created' | 'passed' | 'not_due'> {
    return runInWorkspace(this.db, workspaceId, async (tx) => {
      const [row] = await tx
        .select()
        .from(goals)
        .where(
          and(
            eq(goals.workspaceId, workspaceId),
            eq(goals.id, goalId),
            isContributing(),
          ),
        )
        .for('update');
      const date = row?.nextContributionOn;
      if (!row || !date || date > (await this.todayIn(tx, timezone))) {
        return 'not_due';
      }

      const [done] = await tx
        .select({ dueOn: goalContributions.dueOn })
        .from(goalContributions)
        .where(
          and(
            eq(goalContributions.workspaceId, workspaceId),
            eq(goalContributions.goalId, goalId),
            eq(goalContributions.dueOn, date),
          ),
        );
      // The fund keeps growing; a reached deadline goal needs nothing more.
      const reached =
        row.kind === 'sinking' &&
        (await this.walletService.balanceOf(workspaceId, row.walletId, tx)) >=
          row.target!;

      const creates = !done && !reached;
      if (creates) {
        const transactionId = await this.transactionService.createGoalTransfer(
          tx,
          workspaceId,
          {
            amount: row.autoAmount!,
            walletId: row.autoWalletId!,
            toWalletId: row.walletId,
          },
          { date, timezone },
        );
        await tx
          .insert(goalContributions)
          .values({ workspaceId, goalId, dueOn: date, transactionId });
      }
      await this.save(tx, row, {
        nextContributionOn: followingContributionOn(date),
      });
      return creates ? 'created' : 'passed';
    });
  }
}
