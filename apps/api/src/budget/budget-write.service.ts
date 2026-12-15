import {
  MAX_VND_AMOUNT,
  budgetPeriod,
  idSchema,
  paceOf,
  type BudgetBucketCreate,
  type BudgetBucketUpdate,
  type BudgetAutomation,
  type BudgetAutomationUpdate,
  type BudgetCover,
  type BudgetLeftoverMove,
  type BudgetMethod,
  type BudgetPeriod,
  type BudgetPlanUpdate,
  type BudgetShares,
  type BudgetSetup,
  type BudgetView,
  type Category,
  presetBuckets,
  SYSTEM_NAMES,
  isDefaultCategoryName,
  type DefaultCategoryKey,
  type Language,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, gte, max, sql } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { RecurringRuleService } from '../transaction/recurring-rule.service.js';
import { TransactionLedgerService } from '../transaction/transaction-ledger.service.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import {
  leftoverOffer,
  newestClosedPeriod,
  splitIncomeOf,
} from './budget-automation.js';
import {
  bucketViewsOf,
  spentTotals,
  spendingByBucket,
  unassignedOf,
  unmappedLinesOf,
  withSetAside,
  type BudgetBucketRow,
} from './budget-calc.js';
import {
  budgetBuckets,
  budgetCategoryMappings,
  budgetPeriodSnapshots,
  budgetPlans,
  budgetStartDays,
  type BudgetPlanStatus as PlanStatus,
} from './budget.schema.js';
import {
  BudgetService,
  duePeriodsToClose,
  endedPeriodsBefore,
  rescheduleStartDay,
  resolveBudgetPeriod,
} from './budget.service.js';
import type { BudgetSnapshot } from './budget.snapshot.js';
import { UserDirectoryService } from '../auth/user-directory.service.js';

/** The six jars share the whole income. */
const WHOLE_INCOME_BPS = 10_000;

/** The methods whose groups already take the whole income. */
const RATIO_METHODS: readonly BudgetMethod[] = ['jars', 'fifty_thirty_twenty'];

/**
 * Which default categories a method's defaults map (see
 * `category/default-categories.ts`), found by name in either language
 * (ADR-090). A renamed or deleted category simply starts unmapped, on a line of
 * its own.
 */
const DEFAULT_MAPPING_BY_KEY: Record<string, readonly DefaultCategoryKey[]> = {
  essentials: ['food', 'coffee', 'transport', 'bills', 'health', 'other'],
  education: ['education'],
  enjoyment: ['shopping', 'entertainment'],
  needs: ['food', 'coffee', 'transport', 'bills', 'health', 'education'],
  wants: ['shopping', 'entertainment', 'other'],
};

interface PlanRow {
  id: string;
  method: BudgetMethod;
  income: bigint;
  status: PlanStatus;
  revision: number;
  splitOnPayday: boolean;
  splitPeriodStart: string | null;
  suggestLeftover: boolean;
  leftoverPeriodStart: string | null;
}

interface StartDayChange {
  startDay: number;
  effectiveFrom: string;
  bridgingEnd: string | null;
}

function conflict(message: string): AppError {
  return new AppError('CONFLICT', HttpStatus.CONFLICT, message);
}

function invalid(path: (string | number)[], message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path, message }],
  );
}

/** A path id that cannot be one of ours is a 404, as for a transaction id. */
function bucketIdOf(id: string): string {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) throw new NotFoundException();
  return parsed.data;
}

/** A unique index says the expected race was lost; both are conflicts. */
function isUniqueViolation(error: unknown): boolean {
  const direct = (error as { code?: string }).code;
  const wrapped = (error as { cause?: { code?: string } }).cause?.code;
  return direct === '23505' || wrapped === '23505';
}

/**
 * Every change that S04 and S08 make to the plan (ADR-032). A limit never moves
 * money: no method here writes a transaction, a wallet balance, or a closed
 * period. Each write holds the workspace's budget lock, so two of them cannot
 * both read the same plan and then both pass its checks.
 */
@Injectable()
export class BudgetWriteService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly categoryService: CategoryService,
    private readonly transactionService: TransactionService,
    private readonly budgetService: BudgetService,
    private readonly recurringRules: RecurringRuleService,
    private readonly ledger: TransactionLedgerService,
    private readonly users: UserDirectoryService,
  ) {}

  /** The view a write answers with, naming categories for whoever wrote. */
  private async viewFor(
    workspaceId: string,
    userId: string,
    options: { periodStart?: string } = {},
  ): Promise<BudgetView> {
    return this.budgetService.getView(workspaceId, {
      ...options,
      language: await this.users.languageOf(userId),
    });
  }

  /** Only the owner sets a workspace up, changes it, and confirms a cover. */
  private async requireOwner(workspaceId: string, userId: string) {
    if (!(await this.workspaceAccess.isOwner(userId, workspaceId))) {
      throw new AppError(
        'FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Only the owner may change the budget',
      );
    }
  }

  /**
   * One budget write at a time for a workspace, held until its transaction ends.
   * The key comes from the canonical uuid, so two spellings of one workspace
   * take the same lock.
   */
  private async lockPlan(tx: Tx, workspaceId: string): Promise<void> {
    const canonical = idSchema.parse(workspaceId).toLowerCase();
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${'budget:' + canonical})::bigint)`,
    );
  }

  /** The workspace day, read under the lock so a queued write cannot use yesterday. */
  private async todayIn(tx: Tx, timezone: string): Promise<string> {
    // statement_timestamp() is this statement's clock; now() would be the
    // transaction's start, which a write queued across midnight would carry in.
    const result = await tx.execute(sql`
      select to_char(statement_timestamp() at time zone ${timezone}, 'YYYY-MM-DD') as today
    `);
    const row = result.rows[0] as { today: string } | undefined;
    if (!row) throw new Error('Failed to read the workspace day');
    return row.today;
  }

  /** Moves the plan's revision, so a client's offer names the plan it saw. */
  private async bumpRevision(tx: Tx, workspaceId: string, id: string) {
    await tx
      .update(budgetPlans)
      .set({ revision: sql`${budgetPlans.revision} + 1` })
      .where(
        and(eq(budgetPlans.workspaceId, workspaceId), eq(budgetPlans.id, id)),
      );
  }

  private async planIn(tx: Tx, workspaceId: string): Promise<PlanRow | null> {
    const [row] = await tx
      .select({
        id: budgetPlans.id,
        method: budgetPlans.method,
        income: budgetPlans.income,
        status: budgetPlans.status,
        revision: budgetPlans.revision,
        splitOnPayday: budgetPlans.splitOnPayday,
        splitPeriodStart: budgetPlans.splitPeriodStart,
        suggestLeftover: budgetPlans.suggestLeftover,
        leftoverPeriodStart: budgetPlans.leftoverPeriodStart,
      })
      .from(budgetPlans)
      .where(eq(budgetPlans.workspaceId, workspaceId))
      .limit(1);
    return row ?? null;
  }

  private async requirePlan(tx: Tx, workspaceId: string): Promise<PlanRow> {
    const plan = await this.planIn(tx, workspaceId);
    if (!plan) throw conflict('The workspace has no budget plan yet');
    return plan;
  }

  private async changesIn(
    tx: Tx,
    workspaceId: string,
  ): Promise<StartDayChange[]> {
    return tx
      .select({
        startDay: budgetStartDays.startDay,
        effectiveFrom: budgetStartDays.effectiveFrom,
        bridgingEnd: budgetStartDays.bridgingEnd,
      })
      .from(budgetStartDays)
      .where(eq(budgetStartDays.workspaceId, workspaceId))
      .orderBy(asc(budgetStartDays.effectiveFrom));
  }

  private async bucketsIn(
    tx: Tx,
    workspaceId: string,
    method: BudgetMethod,
  ): Promise<BudgetBucketRow[]> {
    return tx
      .select({
        id: budgetBuckets.id,
        parentId: budgetBuckets.parentId,
        key: budgetBuckets.key,
        role: budgetBuckets.role,
        name: budgetBuckets.name,
        shareBps: budgetBuckets.shareBps,
        limitAmount: budgetBuckets.limitAmount,
        position: budgetBuckets.position,
      })
      .from(budgetBuckets)
      .where(
        and(
          eq(budgetBuckets.workspaceId, workspaceId),
          eq(budgetBuckets.method, method),
        ),
      )
      .orderBy(
        asc(budgetBuckets.position),
        asc(budgetBuckets.name),
        asc(budgetBuckets.id),
      );
  }

  private async mappingIn(
    tx: Tx,
    workspaceId: string,
    method: BudgetMethod,
  ): Promise<Map<string, string>> {
    const rows = await tx
      .select({
        categoryId: budgetCategoryMappings.categoryId,
        bucketId: budgetCategoryMappings.bucketId,
      })
      .from(budgetCategoryMappings)
      .where(
        and(
          eq(budgetCategoryMappings.workspaceId, workspaceId),
          eq(budgetCategoryMappings.method, method),
        ),
      );
    return new Map(rows.map((row) => [row.categoryId, row.bucketId]));
  }

  private async closedStartsIn(
    tx: Tx,
    workspaceId: string,
  ): Promise<Set<string>> {
    const rows = await tx
      .select({ start: budgetPeriodSnapshots.periodStart })
      .from(budgetPeriodSnapshots)
      .where(eq(budgetPeriodSnapshots.workspaceId, workspaceId));
    return new Set(rows.map((row) => row.start));
  }

  /**
   * The plan of a period that has ended is its own: once a period has rolled
   * over, the open plan may not change until that period is closed, so a later
   * method or limit cannot leak into it.
   */
  private async assertOpenPlan(
    tx: Tx,
    workspaceId: string,
    changes: readonly StartDayChange[],
    fallbackStartDay: number,
    today: string,
  ): Promise<void> {
    const { period } = resolveBudgetPeriod(today, changes, fallbackStartDay);
    const ended = endedPeriodsBefore(period, changes, fallbackStartDay);
    if (ended.length === 0) return;
    const closed = await this.closedStartsIn(tx, workspaceId);
    if (ended.some((item) => !closed.has(item.start))) {
      throw conflict(
        'Close every period that has ended before changing the plan',
      );
    }
  }

  /**
   * Zero-based is a draft until every đồng is placed; the other methods are
   * always whole. An assigned sum above the income cannot be saved at all.
   */
  private zeroBasedStatus(
    plan: { method: BudgetMethod; income: bigint },
    buckets: readonly BudgetBucketRow[],
    limits: ReadonlyMap<string, bigint>,
  ): PlanStatus {
    if (plan.method !== 'zero_based') return 'active';
    const assigned = buckets
      .filter((bucket) => bucket.parentId === null)
      .reduce((sum, bucket) => sum + (limits.get(bucket.id) ?? 0n), 0n);
    if (assigned > plan.income) {
      throw invalid(
        ['limit'],
        'The limits add up to more than the plan income',
      );
    }
    return assigned === plan.income ? 'active' : 'draft';
  }

  /** The buckets and the default mapping that a method starts with. */
  private async createDefaults(
    tx: Tx,
    workspaceId: string,
    method: BudgetMethod,
    categories: readonly Category[],
    language: Language,
  ): Promise<void> {
    if (!RATIO_METHODS.includes(method)) return;
    const defaults = presetBuckets(method, language);

    const inserted = await tx
      .insert(budgetBuckets)
      .values(
        defaults.map((bucket, index) => ({
          workspaceId,
          method,
          parentId: null,
          key: bucket.key,
          role: 'group' as const,
          name: bucket.name,
          shareBps: bucket.shareBps,
          limitAmount: 0n,
          position: index,
        })),
      )
      .returning({ id: budgetBuckets.id, key: budgetBuckets.key });

    const byKey = new Map(inserted.map((row) => [row.key, row.id]));
    const mappings: {
      workspaceId: string;
      method: BudgetMethod;
      categoryId: string;
      bucketId: string;
    }[] = [];
    for (const [key, defaultKeys] of Object.entries(DEFAULT_MAPPING_BY_KEY)) {
      const bucketId = byKey.get(key as (typeof inserted)[number]['key']);
      if (!bucketId) continue;
      const mapped = categories.filter(
        (item) =>
          item.kind === 'expense' &&
          defaultKeys.some((each) => isDefaultCategoryName(item.name, each)),
      );
      for (const category of mapped) {
        mappings.push({
          workspaceId,
          method,
          categoryId: category.id,
          bucketId,
        });
      }
    }
    if (mappings.length > 0) {
      await tx
        .insert(budgetCategoryMappings)
        .values(mappings)
        .onConflictDoNothing();
    }
  }

  async setup(
    workspaceId: string,
    userId: string,
    input: BudgetSetup,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    const language = await this.users.languageOf(userId);

    try {
      await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
        await this.lockPlan(tx, validWorkspaceId);
        const today = await this.todayIn(tx, calendar.timezone);
        if (await this.planIn(tx, validWorkspaceId)) {
          throw conflict('The workspace already has a budget plan');
        }
        await tx.insert(budgetPlans).values({
          workspaceId: validWorkspaceId,
          method: input.method,
          income: input.income,
          status: this.zeroBasedStatus(
            { method: input.method, income: input.income },
            [],
            new Map(),
          ),
        });
        await this.createDefaults(
          tx,
          validWorkspaceId,
          input.method,
          categories,
          language,
        );
        // The first confirmation counts from the period that holds today, so the
        // day applies at once; no earlier boundary exists to bridge.
        await tx.insert(budgetStartDays).values({
          workspaceId: validWorkspaceId,
          startDay: input.startDay,
          effectiveFrom: budgetPeriod(today, input.startDay).start,
          bridgingEnd: null,
          previousStartDay: null,
          confirmedBy: userId,
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('The workspace already has a budget plan');
      }
      throw error;
    }

    return this.viewFor(validWorkspaceId, userId);
  }

  async updatePlan(
    workspaceId: string,
    userId: string,
    input: BudgetPlanUpdate,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    const language = await this.users.languageOf(userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const method = input.method ?? plan.method;
      const income = input.income ?? plan.income;
      const buckets = await this.bucketsIn(tx, validWorkspaceId, method);
      const status = this.zeroBasedStatus(
        { method, income },
        buckets,
        new Map(buckets.map((bucket) => [bucket.id, bucket.limitAmount])),
      );

      await tx
        .update(budgetPlans)
        .set({
          method,
          income,
          status,
          revision: sql`${budgetPlans.revision} + 1`,
        })
        .where(
          and(
            eq(budgetPlans.workspaceId, validWorkspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );

      // A method keeps the buckets it already has; a new one starts from its
      // defaults, so switching back and forth never loses a limit.
      if (method !== plan.method) {
        const existing = await tx
          .select({ id: budgetBuckets.id })
          .from(budgetBuckets)
          .where(
            and(
              eq(budgetBuckets.workspaceId, validWorkspaceId),
              eq(budgetBuckets.method, method),
            ),
          )
          .limit(1);
        if (existing.length === 0) {
          await this.createDefaults(
            tx,
            validWorkspaceId,
            method,
            categories,
            language,
          );
        }
      }
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /**
   * A new first day applies at once (ADR-086): the open period moves to the new
   * day's period, and no closed period changes. An ended period that is still
   * open does not block it, because this write can redraw that period.
   */
  async changeStartDay(
    workspaceId: string,
    userId: string,
    startDay: number,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const today = await this.todayIn(tx, calendar.timezone);
      const open = resolveBudgetPeriod(today, changes, calendar.monthStartDay);
      const closed = await newestClosedPeriod(tx, validWorkspaceId);
      const { deleteFrom, rows } = rescheduleStartDay({
        changes,
        fallbackStartDay: calendar.monthStartDay,
        today,
        startDay,
        closedEnd: closed?.periodEnd ?? null,
      });

      await tx
        .delete(budgetStartDays)
        .where(
          and(
            eq(budgetStartDays.workspaceId, validWorkspaceId),
            gte(budgetStartDays.effectiveFrom, deleteFrom),
          ),
        );
      if (rows.length > 0) {
        await tx.insert(budgetStartDays).values(
          rows.map((row) => ({
            workspaceId: validWorkspaceId,
            ...row,
            previousStartDay: open.startDay,
            confirmedBy: userId,
          })),
        );
      }

      // The split ran for the open period; moving its start must not run it again.
      const { period } = resolveBudgetPeriod(
        today,
        await this.changesIn(tx, validWorkspaceId),
        calendar.monthStartDay,
      );
      await tx
        .update(budgetPlans)
        .set({
          splitPeriodStart:
            plan.splitPeriodStart === open.period.start
              ? period.start
              : plan.splitPeriodStart,
          revision: sql`${budgetPlans.revision} + 1`,
        })
        .where(
          and(
            eq(budgetPlans.workspaceId, validWorkspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /**
   * The shares of every jar at once: they must add up to the whole income, which
   * one share on its own can never do.
   */
  async updateShares(
    workspaceId: string,
    userId: string,
    input: BudgetShares,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      if (plan.method !== 'jars') {
        throw invalid(
          ['shares'],
          'Only the six jars split the income by a share that the owner edits',
        );
      }
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      const groups = new Map(
        buckets
          .filter((bucket) => bucket.role === 'group')
          .map((bucket) => [bucket.id, bucket]),
      );
      const asked = new Set(input.shares.map((share) => share.bucketId));
      if (asked.size !== input.shares.length) {
        throw invalid(['shares'], 'A jar is named once');
      }
      if (asked.size !== groups.size) {
        throw invalid(['shares'], 'Every jar of the method takes a share');
      }
      for (const share of input.shares) {
        if (!groups.has(share.bucketId)) {
          throw invalid(['shares'], 'A share belongs to a jar of this method');
        }
      }

      const next = new Map(
        Array.from(groups, ([id, bucket]) => [id, bucket.shareBps ?? 0]),
      );
      for (const share of input.shares)
        next.set(share.bucketId, share.shareBps);
      const total = Array.from(next.values()).reduce(
        (sum, share) => sum + share,
        0,
      );
      if (total !== WHOLE_INCOME_BPS) {
        throw invalid(['shares'], 'The jars must add up to 100%');
      }

      for (const [bucketId, share] of next) {
        await tx
          .update(budgetBuckets)
          .set({ shareBps: share })
          .where(
            and(
              eq(budgetBuckets.workspaceId, validWorkspaceId),
              eq(budgetBuckets.method, plan.method),
              eq(budgetBuckets.id, bucketId),
            ),
          );
      }
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /** The next free position among a method's buckets. */
  private async nextPosition(
    tx: Tx,
    workspaceId: string,
    method: BudgetMethod,
  ): Promise<number> {
    const [row] = await tx
      .select({ highest: max(budgetBuckets.position) })
      .from(budgetBuckets)
      .where(
        and(
          eq(budgetBuckets.workspaceId, workspaceId),
          eq(budgetBuckets.method, method),
        ),
      );
    return (row?.highest ?? -1) + 1;
  }

  async createBucket(
    workspaceId: string,
    userId: string,
    input: BudgetBucketCreate,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      const parentId = input.parentId ?? null;
      if (parentId !== null) {
        const parent = buckets.find((bucket) => bucket.id === parentId);
        if (!parent) {
          throw invalid(['parentId'], 'No such bucket in this method');
        }
        if (parent.role !== 'group') {
          throw invalid(['parentId'], 'A jar is what holds envelopes');
        }
      } else if (RATIO_METHODS.includes(plan.method)) {
        // The groups of these methods already share out the whole income.
        throw invalid(
          ['parentId'],
          'This method gives the whole income to its jars, so a new limit belongs to one of them',
        );
      }

      await tx.insert(budgetBuckets).values({
        workspaceId: validWorkspaceId,
        method: plan.method,
        parentId,
        key: null,
        role: input.role ?? 'bucket',
        name: input.name,
        shareBps: null,
        limitAmount: input.limit,
        position: await this.nextPosition(tx, validWorkspaceId, plan.method),
      });

      await this.refreshStatus(tx, validWorkspaceId, plan);
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  async updateBucket(
    workspaceId: string,
    userId: string,
    bucketId: string,
    input: BudgetBucketUpdate,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validBucketId = bucketIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      const bucket = buckets.find((item) => item.id === validBucketId);
      if (!bucket) throw invalid(['bucketId'], 'No such bucket in this method');

      const values: { name?: string; limitAmount?: bigint } = {};
      if (input.name !== undefined) values.name = input.name;
      if (input.limit !== undefined) {
        if (bucket.role === 'group') {
          throw invalid(
            ['limit'],
            'A jar takes its limit from its share of the income',
          );
        }
        if (input.expectedLimit === undefined) {
          throw invalid(
            ['expectedLimit'],
            'A limit is written against the one it replaces',
          );
        }
        // A cover or another edit may have moved it since this draft opened.
        if (input.expectedLimit !== bucket.limitAmount) {
          throw conflict('The plan changed; read the bucket again');
        }
        values.limitAmount = input.limit;
      }

      await tx
        .update(budgetBuckets)
        .set(values)
        .where(
          and(
            eq(budgetBuckets.workspaceId, validWorkspaceId),
            eq(budgetBuckets.method, plan.method),
            eq(budgetBuckets.id, validBucketId),
          ),
        );

      await this.refreshStatus(tx, validWorkspaceId, plan);
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  async deleteBucket(
    workspaceId: string,
    userId: string,
    bucketId: string,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validBucketId = bucketIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      const bucket = buckets.find((item) => item.id === validBucketId);
      if (!bucket) throw invalid(['bucketId'], 'No such bucket in this method');
      if (bucket.role === 'group') {
        throw invalid(['bucketId'], 'A jar of the method stays');
      }
      if (buckets.some((item) => item.parentId === validBucketId)) {
        throw conflict('The bucket still holds envelopes');
      }

      // The mapping of the bucket goes with it, and its spending shows as a
      // line of its own until the owner maps it again.
      await tx
        .delete(budgetBuckets)
        .where(
          and(
            eq(budgetBuckets.workspaceId, validWorkspaceId),
            eq(budgetBuckets.method, plan.method),
            eq(budgetBuckets.id, validBucketId),
          ),
        );

      await this.refreshStatus(tx, validWorkspaceId, plan);
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /** Recomputes zero-based draft or active from the limits as they now stand. */
  private async refreshStatus(
    tx: Tx,
    workspaceId: string,
    plan: PlanRow,
  ): Promise<void> {
    const buckets = await this.bucketsIn(tx, workspaceId, plan.method);
    const status = this.zeroBasedStatus(
      plan,
      buckets,
      new Map(buckets.map((bucket) => [bucket.id, bucket.limitAmount])),
    );
    if (status !== plan.status) {
      await tx
        .update(budgetPlans)
        .set({ status })
        .where(
          and(
            eq(budgetPlans.workspaceId, workspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );
    }
  }

  async setMapping(
    workspaceId: string,
    userId: string,
    categoryId: string,
    bucketId: string | null,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const parsedCategory = idSchema.safeParse(categoryId);
    if (!parsedCategory.success) throw new NotFoundException();
    const validCategoryId = parsedCategory.data;
    const validBucketId = bucketId === null ? null : bucketIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );

      const category = await this.categoryService.findInWorkspace(
        validWorkspaceId,
        validCategoryId,
        tx,
      );
      if (!category) {
        throw invalid(['categoryId'], 'No such category in this workspace');
      }
      if (category.kind !== 'expense') {
        throw invalid(['categoryId'], 'Only spending is planned');
      }

      if (validBucketId === null) {
        await tx
          .delete(budgetCategoryMappings)
          .where(
            and(
              eq(budgetCategoryMappings.workspaceId, validWorkspaceId),
              eq(budgetCategoryMappings.method, plan.method),
              eq(budgetCategoryMappings.categoryId, validCategoryId),
            ),
          );
        await this.bumpRevision(tx, validWorkspaceId, plan.id);
        return;
      }

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      if (!buckets.some((bucket) => bucket.id === validBucketId)) {
        throw invalid(['bucketId'], 'No such bucket in this method');
      }

      await tx
        .insert(budgetCategoryMappings)
        .values({
          workspaceId: validWorkspaceId,
          method: plan.method,
          categoryId: validCategoryId,
          bucketId: validBucketId,
        })
        .onConflictDoUpdate({
          target: [
            budgetCategoryMappings.workspaceId,
            budgetCategoryMappings.method,
            budgetCategoryMappings.categoryId,
          ],
          set: { bucketId: validBucketId, updatedAt: new Date() },
        });
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /**
   * A full cover from the "Khác" the owner confirmed, in the period the offer
   * was shown, and only that: both limits change in one write, their total
   * stays the same, and nothing becomes a transfer. A stale request, another
   * source, another period, or a source that no longer holds enough writes
   * nothing.
   */
  async cover(
    workspaceId: string,
    userId: string,
    input: BudgetCover,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      if (plan.revision !== input.expectedRevision) {
        throw conflict('The plan changed; read it again');
      }
      const changes = await this.changesIn(tx, validWorkspaceId);
      const day = await this.todayIn(tx, calendar.timezone);
      await this.assertOpenPlan(
        tx,
        validWorkspaceId,
        changes,
        calendar.monthStartDay,
        day,
      );
      const open = resolveBudgetPeriod(day, changes, calendar.monthStartDay);
      const asked = resolveBudgetPeriod(
        input.periodStart,
        changes,
        calendar.monthStartDay,
      );
      if (open.period.start !== asked.period.start) {
        throw conflict('The offer belongs to another period');
      }

      const buckets = await this.bucketsIn(tx, validWorkspaceId, plan.method);
      const target = buckets.find((bucket) => bucket.id === input.bucketId);
      if (!target) throw invalid(['bucketId'], 'No such bucket in this method');
      if (target.role === 'group') {
        throw invalid(['bucketId'], 'A jar takes its limit from its share');
      }
      const source = buckets.find(
        (bucket) => bucket.id === input.sourceBucketId,
      );
      if (!source || source.role !== 'other') {
        throw invalid(
          ['sourceBucketId'],
          'No catch-all bucket to cover from here',
        );
      }
      // A jar is what makes two buckets siblings; two top-level ones are not.
      if (
        source.id === target.id ||
        target.parentId === null ||
        source.parentId !== target.parentId
      ) {
        throw invalid(
          ['sourceBucketId'],
          'The cover comes from a sibling of the same jar',
        );
      }

      const [mapping, spending] = await Promise.all([
        this.mappingIn(tx, validWorkspaceId, plan.method),
        this.transactionService.sumExpensesByCategory(
          validWorkspaceId,
          open.period,
          calendar.timezone,
          tx,
        ),
      ]);
      const spent = spentTotals(buckets, spendingByBucket(mapping, spending));
      const targetSpent = spent.get(target.id) ?? 0n;
      const overPlan = targetSpent - target.limitAmount;
      if (overPlan <= 0n) throw conflict('The bucket is not over its plan');
      if (input.expectedBucketLimit !== target.limitAmount) {
        throw conflict('The plan changed; read the bucket again');
      }
      if (input.expectedSourceLimit !== source.limitAmount) {
        throw conflict('The plan changed; read the bucket again');
      }
      if (input.amount !== overPlan) {
        throw conflict('Only the whole amount over plan is covered');
      }
      const sourceLeft = source.limitAmount - (spent.get(source.id) ?? 0n);
      if (sourceLeft < overPlan) {
        throw conflict('The catch-all bucket does not have that much left');
      }
      if (target.limitAmount + overPlan > MAX_VND_AMOUNT) {
        throw invalid(
          ['amount'],
          'The limits of this bucket cannot be stored above the largest amount',
        );
      }

      // Checked again by each write, so two covers cannot read the same limits.
      const [raised] = await tx
        .update(budgetBuckets)
        .set({
          limitAmount: target.limitAmount + overPlan,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(budgetBuckets.workspaceId, validWorkspaceId),
            eq(budgetBuckets.method, plan.method),
            eq(budgetBuckets.id, target.id),
            eq(budgetBuckets.limitAmount, input.expectedBucketLimit),
          ),
        )
        .returning({ id: budgetBuckets.id });
      if (!raised) throw conflict('The plan changed; read the bucket again');

      const [lowered] = await tx
        .update(budgetBuckets)
        .set({
          limitAmount: source.limitAmount - overPlan,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(budgetBuckets.workspaceId, validWorkspaceId),
            eq(budgetBuckets.method, plan.method),
            eq(budgetBuckets.id, source.id),
            eq(budgetBuckets.limitAmount, input.expectedSourceLimit),
          ),
        )
        .returning({ id: budgetBuckets.id });
      if (!lowered) {
        // The transaction rolls back, so no half cover is left behind.
        throw conflict('The plan changed; read the bucket again');
      }
      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /**
   * Writes the snapshot of an ended period. The close by hand and the close job
   * both go through here, so they freeze the same image. The caller holds the
   * budget lock and has checked that the period may close.
   */
  private async freezePeriod(
    tx: Tx,
    {
      workspaceId,
      timezone,
      categories,
      plan,
      period,
      startDay,
      closedBy,
    }: {
      workspaceId: string;
      timezone: string;
      categories: Category[];
      plan: PlanRow;
      period: BudgetPeriod;
      startDay: number;
      /** Null when the job closes the period (ADR-033). */
      closedBy: string | null;
    },
  ): Promise<void> {
    const [buckets, mapping, spending] = await Promise.all([
      this.bucketsIn(tx, workspaceId, plan.method),
      this.mappingIn(tx, workspaceId, plan.method),
      this.transactionService.sumExpensesByCategory(
        workspaceId,
        period,
        timezone,
        tx,
      ),
    ]);
    // The period is over, so the whole of it has passed.
    const views = bucketViewsOf({
      income: plan.income,
      buckets,
      own: spendingByBucket(mapping, spending),
      pace: paceOf(period, period.end),
    });
    const unmapped = unmappedLinesOf(categories, mapping, spending);
    const spentTotal =
      views
        .filter((bucket) => bucket.parentId === null)
        .reduce((sum, bucket) => sum + bucket.spent, 0n) +
      unmapped.reduce((sum, line) => sum + line.spent, 0n);
    const setAside = await this.budgetService.setAsideIn(
      tx,
      workspaceId,
      plan.method,
      period,
      timezone,
    );

    const snapshot: BudgetSnapshot = {
      method: plan.method,
      status: plan.status,
      revision: plan.revision,
      income: plan.income.toString(),
      startDay,
      period,
      spentTotal: spentTotal.toString(),
      setAside: setAside.toString(),
      buckets: withSetAside(views, plan.method, setAside).map((bucket) => ({
        id: bucket.id,
        parentId: bucket.parentId,
        key: bucket.key,
        role: bucket.role,
        name: bucket.name,
        shareBps: bucket.shareBps,
        limit: bucket.limit.toString(),
        spent: bucket.spent.toString(),
        expected: bucket.expected.toString(),
        status: bucket.status,
      })),
      mapping: Array.from(mapping, ([categoryId, bucketId]) => ({
        categoryId,
        bucketId,
      })),
      unmapped: unmapped.map((line) => ({
        categoryId: line.categoryId,
        name: line.name,
        spent: line.spent.toString(),
      })),
      unassigned:
        plan.method === 'zero_based'
          ? unassignedOf(plan.income, views).toString()
          : '0',
    };

    await tx.insert(budgetPeriodSnapshots).values({
      workspaceId,
      periodStart: period.start,
      periodEnd: period.end,
      method: plan.method,
      income: plan.income,
      snapshot,
      closedBy,
    });
    await this.bumpRevision(tx, workspaceId, plan.id);
  }

  /**
   * The owner's close by hand: freezes the plan and the spending of a period
   * that has ended, read in one transaction with the mapping it was counted
   * with. It may run as soon as the period has ended, without the job's grace.
   */
  async close(
    workspaceId: string,
    userId: string,
    periodStart: string,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const categories = await this.categoryService.listOrdered(validWorkspaceId);

    try {
      await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
        await this.lockPlan(tx, validWorkspaceId);
        const plan = await this.requirePlan(tx, validWorkspaceId);
        const changes = await this.changesIn(tx, validWorkspaceId);
        const day = await this.todayIn(tx, calendar.timezone);
        const { period, startDay } = resolveBudgetPeriod(
          periodStart,
          changes,
          calendar.monthStartDay,
        );
        if (period.end >= day) {
          throw conflict('The period has not ended yet');
        }
        const firstDay = changes.reduce<string | null>(
          (first, change) =>
            first === null || change.effectiveFrom < first
              ? change.effectiveFrom
              : first,
          null,
        );
        if (firstDay !== null && period.end < firstDay) {
          throw conflict('The period ended before the plan began');
        }
        const [closed] = await tx
          .select({ id: budgetPeriodSnapshots.id })
          .from(budgetPeriodSnapshots)
          .where(
            and(
              eq(budgetPeriodSnapshots.workspaceId, validWorkspaceId),
              eq(budgetPeriodSnapshots.periodStart, period.start),
            ),
          )
          .limit(1);
        if (closed) throw conflict('The period is already closed');

        await this.freezePeriod(tx, {
          workspaceId: validWorkspaceId,
          timezone: calendar.timezone,
          categories,
          plan,
          period,
          startDay,
          closedBy: userId,
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('The period is already closed');
      }
      throw error;
    }

    return this.viewFor(validWorkspaceId, userId, { periodStart });
  }

  /**
   * The owner's switches. Only the ones that are sent change, under the lock, so
   * that no switch is put back from an earlier read (ADR-040).
   */
  async updateAutomation(
    workspaceId: string,
    userId: string,
    input: BudgetAutomationUpdate,
  ): Promise<BudgetAutomation> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      await tx
        .update(budgetPlans)
        .set({
          ...(input.splitOnPayday === undefined
            ? {}
            : { splitOnPayday: input.splitOnPayday }),
          ...(input.suggestLeftover === undefined
            ? {}
            : { suggestLeftover: input.suggestLeftover }),
          revision: sql`${budgetPlans.revision} + 1`,
        })
        .where(
          and(
            eq(budgetPlans.workspaceId, validWorkspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );
    });

    return this.budgetService.getAutomation(validWorkspaceId);
  }

  /**
   * Sets the plan income from the salary of the open period, once for each
   * period, for the planning run (ADR-040). It waits while an ended period is
   * open, so a new salary cannot reach that period's snapshot. It writes the plan
   * and nothing else. True when it set the income.
   */
  async splitPayday(workspaceId: string): Promise<boolean> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    const salaryIds = categories
      .filter(
        (category) =>
          category.kind === 'income' &&
          isDefaultCategoryName(category.name, 'salary'),
      )
      .map((category) => category.id);
    if (salaryIds.length === 0) return false;

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.planIn(tx, validWorkspaceId);
      if (!plan?.splitOnPayday || !RATIO_METHODS.includes(plan.method)) {
        return false;
      }
      const changes = await this.changesIn(tx, validWorkspaceId);
      const today = await this.todayIn(tx, calendar.timezone);
      const { period } = resolveBudgetPeriod(
        today,
        changes,
        calendar.monthStartDay,
      );
      if (plan.splitPeriodStart === period.start) return false;
      const ended = endedPeriodsBefore(period, changes, calendar.monthStartDay);
      const closed = await this.closedStartsIn(tx, validWorkspaceId);
      if (ended.some((item) => !closed.has(item.start))) return false;

      const income = splitIncomeOf(
        await this.ledger.sumIncomeByCategory(
          validWorkspaceId,
          { start: period.start, end: today },
          calendar.timezone,
          tx,
        ),
        salaryIds,
      );
      if (income === null) return false;

      await tx
        .update(budgetPlans)
        .set({
          income,
          splitPeriodStart: period.start,
          revision: sql`${budgetPlans.revision} + 1`,
        })
        .where(
          and(
            eq(budgetPlans.workspaceId, validWorkspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );
      return true;
    });
  }

  /**
   * The owner's confirmation of the leftover offer: one transfer between two
   * wallets, once for the newest closed period (ADR-040). What it checks, it
   * checks under the lock, so a replay or a second confirmation finds the period
   * already moved and writes nothing.
   */
  async moveLeftover(
    workspaceId: string,
    userId: string,
    input: BudgetLeftoverMove,
  ): Promise<BudgetAutomation> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const language = await this.users.languageOf(userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const offer = leftoverOffer(
        plan,
        await newestClosedPeriod(tx, validWorkspaceId),
      );
      if (!offer || offer.periodStart !== input.periodStart) {
        throw conflict('This offer is old or was already moved');
      }
      if (input.amount > offer.amount) {
        throw invalid(['amount'], 'Move at most the leftover');
      }
      await this.transactionService.createTransfer(tx, validWorkspaceId, {
        // As S01 draws the transfer to savings.
        title: SYSTEM_NAMES.leftoverTransfer[language],
        amount: input.amount,
        walletId: input.walletId,
        toWalletId: input.toWalletId,
      });
      await tx
        .update(budgetPlans)
        .set({
          leftoverPeriodStart: offer.periodStart,
          revision: sql`${budgetPlans.revision} + 1`,
        })
        .where(
          and(
            eq(budgetPlans.workspaceId, validWorkspaceId),
            eq(budgetPlans.id, plan.id),
          ),
        );
    });

    return this.budgetService.getAutomation(validWorkspaceId);
  }

  /**
   * The workspaces that have a budget plan, for the close job. This is the
   * budget's one query across workspaces (ADR-034): it selects ids and nothing
   * else. The other modules with background work have one of their own.
   */
  async workspacesWithPlan(): Promise<string[]> {
    const rows = await this.db
      .select({ workspaceId: budgetPlans.workspaceId })
      .from(budgetPlans)
      .orderBy(asc(budgetPlans.workspaceId));
    return rows.map((row) => row.workspaceId);
  }

  /**
   * The close job for one workspace: closes every period past its grace, oldest
   * first, each in its own transaction, and returns how many it closed. A
   * failure keeps the periods already closed and leaves the later ones open.
   */
  async closeDuePeriods(workspaceId: string): Promise<number> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    let closed = 0;
    while (
      await this.closeOldestDuePeriod(validWorkspaceId, calendar, categories)
    ) {
      closed += 1;
    }
    return closed;
  }

  /**
   * Reads what is due under the lock, so a period that was just closed by hand
   * is skipped. A period also waits while a recurring rule still owes a date up
   * to its end (ADR-034); the close by hand does not. False when nothing is to
   * be closed now.
   */
  private async closeOldestDuePeriod(
    workspaceId: string,
    calendar: { timezone: string; monthStartDay: number },
    categories: Category[],
  ): Promise<boolean> {
    return runInWorkspace(this.db, workspaceId, async (tx) => {
      await this.lockPlan(tx, workspaceId);
      const plan = await this.planIn(tx, workspaceId);
      if (!plan) return false;
      const changes = await this.changesIn(tx, workspaceId);
      const today = await this.todayIn(tx, calendar.timezone);
      const [period] = duePeriodsToClose(
        today,
        changes,
        calendar.monthStartDay,
        await this.closedStartsIn(tx, workspaceId),
      );
      if (!period) return false;
      const owed = await this.recurringRules.earliestOwedDate(workspaceId, tx);
      if (owed !== null && owed <= period.end) return false;
      await this.freezePeriod(tx, {
        workspaceId,
        timezone: calendar.timezone,
        categories,
        plan,
        period,
        startDay: resolveBudgetPeriod(
          period.start,
          changes,
          calendar.monthStartDay,
        ).startDay,
        closedBy: null,
      });
      return true;
    });
  }
}
