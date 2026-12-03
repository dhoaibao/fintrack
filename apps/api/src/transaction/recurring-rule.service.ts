import {
  formatRecurrenceRule,
  idSchema,
  parseRecurrenceRule,
  recurrenceStartProblem,
  type CreateRecurringRuleInput,
  type RecurrenceRule,
  type RecurringRule,
  type UpdateRecurringRuleInput,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, lte, min, sql } from 'drizzle-orm';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { dayAfter, nextOccurrence } from './recurrence-dates.js';
import { recurringRules } from './recurring-rule.schema.js';
import { TransactionService } from './transaction.service.js';

type RuleRow = typeof recurringRules.$inferSelect;

/** The most dates that one run creates for one rule. The next run goes on. */
export const CATCH_UP_LIMIT = 100;

/** What one run did with the due rules of a workspace. */
export interface CreationResult {
  created: number;
  /** The rules whose template stopped being valid. */
  pausedRuleIds: string[];
  /** The rules left as they were, to be tried again by the next run. */
  failures: { ruleId: string; error: unknown }[];
}

/** A rule that runs: neither paused nor deleted. */
function isRunning() {
  return and(isNull(recurringRules.pausedAt), isNull(recurringRules.deletedAt));
}

/** The running rules of one wallet that still have a date to come. */
function runsOn(workspaceId: string, walletId: string) {
  return and(
    eq(recurringRules.workspaceId, idSchema.parse(workspaceId)),
    eq(recurringRules.walletId, idSchema.parse(walletId)),
    isNotNull(recurringRules.nextRunOn),
    isRunning(),
  );
}

/**
 * The latest day that it can be in any timezone, as SQL: the day after the UTC
 * day. A rule that owes a later date is due nowhere.
 */
const LATEST_LOCAL_DAY = sql`(now() at time zone 'UTC')::date + 1`;

function toRule(row: RuleRow): RecurringRule {
  return {
    id: row.id,
    kind: row.kind,
    amount: row.amount,
    walletId: row.walletId,
    categoryId: row.categoryId,
    title: row.title,
    note: row.note,
    rrule: row.rrule,
    startsOn: row.startsOn,
    nextRunOn: row.nextRunOn,
    status:
      row.pausedAt !== null
        ? 'paused'
        : row.nextRunOn === null
          ? 'ended'
          : 'active',
    pausedAt: row.pausedAt?.toISOString() ?? null,
    pauseReason: row.pauseReason,
  };
}

function invalid(path: string, message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: [path], message }],
  );
}

/** A rule text that has passed the input schema, or was stored by this code. */
export function ruleOf(rrule: string): RecurrenceRule {
  const parsed = parseRecurrenceRule(rrule);
  if (!parsed.ok) throw new Error('A recurring rule has an unreadable rrule');
  return parsed.rule;
}

/**
 * Recurring rules (ADR-033, ADR-034): the owner writes them, members read them.
 * A write locks the rule's row, as the creation job does, so neither works from
 * a rule that the other is changing.
 */
@Injectable()
export class RecurringRuleService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly transactionService: TransactionService,
  ) {}

  private async requireOwner(workspaceId: string, userId: string) {
    if (!(await this.workspaceAccess.isOwner(userId, workspaceId))) {
      throw new AppError(
        'FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Only the owner may change recurring rules',
      );
    }
  }

  /** The day in the workspace, by the clock of this statement. */
  private async todayIn(tx: Tx, timezone: string): Promise<string> {
    const result = await tx.execute(sql`
      select to_char(statement_timestamp() at time zone ${timezone}, 'YYYY-MM-DD') as today
    `);
    const row = result.rows[0] as { today: string } | undefined;
    if (!row) throw new Error('Failed to read the workspace day');
    return row.today;
  }

  /** The rule, locked until the transaction ends. A deleted one is gone. */
  private async lockRule(
    tx: Tx,
    workspaceId: string,
    ruleId: string,
  ): Promise<RuleRow> {
    const id = idSchema.safeParse(ruleId);
    if (!id.success) throw new NotFoundException();
    const [row] = await tx
      .select()
      .from(recurringRules)
      .where(
        and(
          eq(recurringRules.workspaceId, workspaceId),
          eq(recurringRules.id, id.data),
          isNull(recurringRules.deletedAt),
        ),
      )
      .for('update');
    if (!row) throw new NotFoundException();
    return row;
  }

  private async save(
    tx: Tx,
    row: RuleRow,
    values: Partial<typeof recurringRules.$inferInsert>,
  ): Promise<RecurringRule> {
    const [saved] = await tx
      .update(recurringRules)
      .set(values)
      .where(
        and(
          eq(recurringRules.workspaceId, row.workspaceId),
          eq(recurringRules.id, row.id),
        ),
      )
      .returning();
    return toRule(saved!);
  }

  /** Runs an owner's change on one rule in the workspace's transaction. */
  private async change(
    workspaceId: string,
    userId: string,
    ruleId: string,
    apply: (tx: Tx, row: RuleRow) => Promise<RecurringRule>,
  ): Promise<RecurringRule> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    return runInWorkspace(this.db, validWorkspaceId, async (tx) =>
      apply(tx, await this.lockRule(tx, validWorkspaceId, ruleId)),
    );
  }

  async list(workspaceId: string): Promise<RecurringRule[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await this.db
      .select()
      .from(recurringRules)
      .where(
        and(
          eq(recurringRules.workspaceId, validWorkspaceId),
          isNull(recurringRules.deletedAt),
        ),
      )
      .orderBy(asc(recurringRules.createdAt), asc(recurringRules.id));
    return rows.map(toRule);
  }

  async create(
    workspaceId: string,
    userId: string,
    input: CreateRecurringRuleInput,
  ): Promise<RecurringRule> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const rule = ruleOf(input.rrule);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      // A rule never fills in the past.
      if (input.startsOn < (await this.todayIn(tx, timezone))) {
        throw invalid('startsOn', 'The start date is in the past');
      }
      await this.transactionService.validateReferences(
        validWorkspaceId,
        input,
        tx,
      );
      const [saved] = await tx
        .insert(recurringRules)
        .values({
          workspaceId: validWorkspaceId,
          kind: input.kind,
          amount: input.amount,
          walletId: input.walletId,
          categoryId: input.categoryId,
          title: input.title ?? null,
          note: input.note ?? null,
          rrule: formatRecurrenceRule(rule),
          startsOn: input.startsOn,
          nextRunOn: nextOccurrence(rule, input.startsOn, input.startsOn),
          createdBy: userId,
        })
        .returning();
      return toRule(saved!);
    });
  }

  /**
   * A change of the template affects only transactions that do not exist yet. A
   * new schedule needs a start date of today or later, and drops the dates that
   * the old one still owed.
   */
  async update(
    workspaceId: string,
    userId: string,
    ruleId: string,
    input: UpdateRecurringRuleInput,
  ): Promise<RecurringRule> {
    const timezone = await this.workspaceAccess.getTimezone(workspaceId);
    return this.change(workspaceId, userId, ruleId, async (tx, row) => {
      const template = {
        kind: input.kind ?? row.kind,
        walletId: input.walletId ?? row.walletId,
        categoryId: input.categoryId ?? row.categoryId,
      };
      const rule = ruleOf(input.rrule ?? row.rrule);
      const rrule = formatRecurrenceRule(rule);
      const startsOn = input.startsOn ?? row.startsOn;
      const newSchedule = rrule !== row.rrule || startsOn !== row.startsOn;
      // A new schedule gives a rule that is not paused a next date, as a resume
      // does, so it is checked as one: nothing is kept (ADR-067).
      const rescheduled = newSchedule && row.pausedAt === null;
      if (rescheduled || input.kind || input.walletId || input.categoryId) {
        // Another edit may keep an archived wallet that the rule already holds.
        await this.transactionService.validateReferences(
          row.workspaceId,
          template,
          tx,
          [],
          rescheduled ? [] : [row.walletId],
        );
      }

      let schedule = {};
      if (newSchedule) {
        if (
          input.startsOn === undefined ||
          input.startsOn < (await this.todayIn(tx, timezone))
        ) {
          throw invalid(
            'startsOn',
            'A new schedule needs a start date of today or later',
          );
        }
        const problem = recurrenceStartProblem(rule, startsOn);
        if (problem) throw invalid(problem.path, problem.message);
        schedule = {
          rrule,
          startsOn,
          nextRunOn: nextOccurrence(rule, startsOn, startsOn),
        };
      }

      return this.save(tx, row, {
        ...template,
        ...schedule,
        amount: input.amount ?? row.amount,
        title: input.title === undefined ? row.title : input.title,
        note: input.note === undefined ? row.note : input.note,
      });
    });
  }

  /**
   * How many rules an archive of the wallet would pause. With `lock`, their rows
   * are held FOR UPDATE until `reader` ends.
   */
  async countRunningOn(
    reader: Db | Tx,
    workspaceId: string,
    walletId: string,
    lock = false,
  ): Promise<number> {
    const query = reader
      .select({ id: recurringRules.id })
      .from(recurringRules)
      .where(runsOn(workspaceId, walletId))
      .orderBy(asc(recurringRules.id));
    return (await (lock ? query.for('update') : query)).length;
  }

  /**
   * Pauses the running rules of a wallet that is being archived, as the job
   * pauses a rule whose wallet it cannot use, and returns how many.
   */
  async pauseRunningOn(
    tx: Tx,
    workspaceId: string,
    walletId: string,
  ): Promise<number> {
    const paused = await tx
      .update(recurringRules)
      .set({ pausedAt: new Date(), pauseReason: 'wallet_invalid' })
      .where(runsOn(workspaceId, walletId))
      .returning({ id: recurringRules.id });
    return paused.length;
  }

  /** Pausing a paused rule keeps the reason that it already has. */
  async pause(
    workspaceId: string,
    userId: string,
    ruleId: string,
  ): Promise<RecurringRule> {
    return this.change(workspaceId, userId, ruleId, async (tx, row) =>
      row.pausedAt !== null
        ? toRule(row)
        : this.save(tx, row, { pausedAt: new Date(), pauseReason: 'owner' }),
    );
  }

  /**
   * Skips the dates that passed while the rule was paused. Resuming a rule that
   * runs changes nothing, so it cannot drop a date that is still owed.
   */
  async resume(
    workspaceId: string,
    userId: string,
    ruleId: string,
  ): Promise<RecurringRule> {
    const timezone = await this.workspaceAccess.getTimezone(workspaceId);
    return this.change(workspaceId, userId, ruleId, async (tx, row) => {
      if (row.pausedAt === null) return toRule(row);
      await this.transactionService.validateReferences(
        row.workspaceId,
        row,
        tx,
      );
      return this.save(tx, row, {
        pausedAt: null,
        pauseReason: null,
        nextRunOn: nextOccurrence(
          ruleOf(row.rrule),
          row.startsOn,
          await this.todayIn(tx, timezone),
        ),
      });
    });
  }

  /** A soft delete: the transactions of the rule stay, linked to it. */
  async remove(
    workspaceId: string,
    userId: string,
    ruleId: string,
  ): Promise<void> {
    await this.change(workspaceId, userId, ruleId, async (tx, row) =>
      this.save(tx, row, { deletedAt: new Date() }),
    );
  }

  /**
   * The workspaces where a rule may be due, for the creation job. This is the
   * module's one query across workspaces (ADR-034): it selects ids and nothing
   * else, and `createDue` then judges each workspace by its own day.
   */
  async workspacesWithDueRules(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ workspaceId: recurringRules.workspaceId })
      .from(recurringRules)
      .where(and(isRunning(), lte(recurringRules.nextRunOn, LATEST_LOCAL_DAY)));
    return rows.map((row) => row.workspaceId);
  }

  /**
   * The earliest date that a running rule still owes, or null. A paused rule
   * owes nothing, because resuming it skips the dates that passed.
   */
  async earliestOwedDate(workspaceId: string, tx: Tx): Promise<string | null> {
    const [row] = await tx
      .select({ date: min(recurringRules.nextRunOn) })
      .from(recurringRules)
      .where(
        and(
          eq(recurringRules.workspaceId, idSchema.parse(workspaceId)),
          isRunning(),
        ),
      );
    return row?.date ?? null;
  }

  /**
   * Creates the dates that the rules of a workspace owe up to its own today, at
   * most `limit` for each rule. A rule that fails does not stop the others.
   */
  async createDue(
    workspaceId: string,
    limit: number = CATCH_UP_LIMIT,
  ): Promise<CreationResult> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const result: CreationResult = {
      created: 0,
      pausedRuleIds: [],
      failures: [],
    };
    const candidates = await this.db
      .select({ id: recurringRules.id })
      .from(recurringRules)
      .where(
        and(
          eq(recurringRules.workspaceId, validWorkspaceId),
          isRunning(),
          lte(recurringRules.nextRunOn, LATEST_LOCAL_DAY),
        ),
      )
      .orderBy(asc(recurringRules.createdAt), asc(recurringRules.id));
    if (candidates.length === 0) return result;
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    for (const { id } of candidates) {
      try {
        for (let dates = 0; dates < limit; dates += 1) {
          const outcome = await this.createNextDate(
            validWorkspaceId,
            id,
            timezone,
          );
          if (outcome === 'created') result.created += 1;
          if (outcome === 'paused') result.pausedRuleIds.push(id);
          if (outcome === 'paused' || outcome === 'not_due') break;
        }
      } catch (error) {
        result.failures.push({ ruleId: id, error });
      }
    }
    return result;
  }

  /**
   * One due date of one rule: the transaction and the move to the next date
   * commit together, under the lock of the rule's row. So a repeated or a
   * concurrent run cannot create a date twice. `existing` is a date that
   * already has its row, such as a deleted one.
   */
  private async createNextDate(
    workspaceId: string,
    ruleId: string,
    timezone: string,
  ): Promise<'created' | 'existing' | 'paused' | 'not_due'> {
    return runInWorkspace(this.db, workspaceId, async (tx) => {
      const [row] = await tx
        .select()
        .from(recurringRules)
        .where(
          and(
            eq(recurringRules.workspaceId, workspaceId),
            eq(recurringRules.id, ruleId),
            isRunning(),
          ),
        )
        .for('update');
      const date = row?.nextRunOn;
      if (!row || !date || date > (await this.todayIn(tx, timezone))) {
        return 'not_due';
      }

      const invalidReference =
        await this.transactionService.findInvalidReference(
          workspaceId,
          row,
          tx,
        );
      if (invalidReference) {
        await this.save(tx, row, {
          pausedAt: new Date(),
          pauseReason:
            invalidReference.field === 'walletId'
              ? 'wallet_invalid'
              : 'category_invalid',
        });
        return 'paused';
      }

      const inserted = await this.transactionService.createRecurring(
        tx,
        workspaceId,
        { ruleId, date, timezone },
        row,
      );
      await this.save(tx, row, {
        nextRunOn: nextOccurrence(
          ruleOf(row.rrule),
          row.startsOn,
          dayAfter(date),
        ),
      });
      return inserted ? 'created' : 'existing';
    });
  }
}
