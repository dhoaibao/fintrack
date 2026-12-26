import {
  MAX_VND_AMOUNT,
  budgetPeriod,
  idSchema,
  monthOf,
  type BudgetBucketCreate,
  type BudgetBucketUpdate,
  type BudgetCover,
  type BudgetMethod,
  type BudgetPlanUpdate,
  type BudgetShares,
  type BudgetSetup,
  type BudgetView,
  type Category,
  presetBuckets,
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
import { and, asc, eq, max, sql } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import {
  spentTotals,
  spendingByBucket,
  type BudgetBucketRow,
} from './budget-calc.js';
import {
  budgetBuckets,
  budgetCategoryMappings,
  budgetIncomeExclusions,
  budgetPlans,
} from './budget.schema.js';
import { BudgetService } from './budget.service.js';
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
  revision: number;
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

/** A path id that cannot be one of ours is a 404. */
function pathIdOf(id: string): string {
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
 * money: no method here writes a transaction or a wallet balance. Each write
 * holds the workspace's budget lock, so two of them cannot both read the same
 * plan and then both pass its checks.
 */
@Injectable()
export class BudgetWriteService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly categoryService: CategoryService,
    private readonly transactionService: TransactionService,
    private readonly budgetService: BudgetService,
    private readonly users: UserDirectoryService,
  ) {}

  /** The view a write answers with, naming categories for whoever wrote. */
  private async viewFor(
    workspaceId: string,
    userId: string,
    options: { month?: string } = {},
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

  /**
   * Moves the plan's revision, so a client's offer names the plan it saw. A plan
   * has no draft (ADR-105); one stored before that is made active on the way,
   * because the table allows a draft for zero-based alone.
   */
  private async bumpRevision(
    tx: Tx,
    workspaceId: string,
    id: string,
    changes: { method?: BudgetMethod } = {},
  ) {
    await tx
      .update(budgetPlans)
      .set({
        ...changes,
        status: 'active',
        revision: sql`${budgetPlans.revision} + 1`,
      })
      .where(
        and(eq(budgetPlans.workspaceId, workspaceId), eq(budgetPlans.id, id)),
      );
  }

  private async planIn(tx: Tx, workspaceId: string): Promise<PlanRow | null> {
    const [row] = await tx
      .select({
        id: budgetPlans.id,
        method: budgetPlans.method,
        revision: budgetPlans.revision,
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
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    const language = await this.users.languageOf(userId);

    try {
      await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
        await this.lockPlan(tx, validWorkspaceId);
        if (await this.planIn(tx, validWorkspaceId)) {
          throw conflict('The workspace already has a budget plan');
        }
        await tx.insert(budgetPlans).values({
          workspaceId: validWorkspaceId,
          method: input.method,
          // The income is read from the transactions; the column is unused.
          income: 0n,
        });
        await this.createDefaults(
          tx,
          validWorkspaceId,
          input.method,
          categories,
          language,
        );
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
    const categories = await this.categoryService.listOrdered(validWorkspaceId);
    const language = await this.users.languageOf(userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      const { method } = input;
      await this.bumpRevision(tx, validWorkspaceId, plan.id, { method });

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

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      if (plan.method !== 'jars') {
        throw invalid(
          ['shares'],
          'Only the six jars split the income by a share that the owner edits',
        );
      }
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

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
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
    const validBucketId = pathIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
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
    const validBucketId = pathIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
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

      await this.bumpRevision(tx, validWorkspaceId, plan.id);
    });

    return this.viewFor(validWorkspaceId, userId);
  }

  /**
   * Ticks or unticks one income of the workspace, also before there is a plan
   * (ADR-105). Only an unticked one has a row. Answers with `month`, the one the
   * owner is looking at.
   */
  async setIncome(
    workspaceId: string,
    userId: string,
    transactionId: string,
    included: boolean,
    month?: string,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validTransactionId = pathIdOf(transactionId);
    await this.requireOwner(validWorkspaceId, userId);
    await this.budgetService.requireBegunMonth(validWorkspaceId, month);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const live = await this.transactionService.isLiveIncome(
        validWorkspaceId,
        validTransactionId,
        tx,
      );
      if (!live) throw new NotFoundException();
      if (included) {
        await tx
          .delete(budgetIncomeExclusions)
          .where(
            and(
              eq(budgetIncomeExclusions.workspaceId, validWorkspaceId),
              eq(budgetIncomeExclusions.transactionId, validTransactionId),
            ),
          );
        return;
      }
      await tx
        .insert(budgetIncomeExclusions)
        .values({
          workspaceId: validWorkspaceId,
          transactionId: validTransactionId,
        })
        .onConflictDoNothing();
    });

    return this.viewFor(validWorkspaceId, userId, { month });
  }

  /** Counts for every month. Answers with `month`, the one on the screen. */
  async setMapping(
    workspaceId: string,
    userId: string,
    categoryId: string,
    bucketId: string | null,
    month?: string,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validCategoryId = pathIdOf(categoryId);
    const validBucketId = bucketId === null ? null : pathIdOf(bucketId);
    await this.requireOwner(validWorkspaceId, userId);
    await this.budgetService.requireBegunMonth(validWorkspaceId, month);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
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

    return this.viewFor(validWorkspaceId, userId, { month });
  }

  /**
   * A full cover from the "Khác" the owner confirmed, in the month the offer was
   * shown, and only that: both limits change in one write, their total stays the
   * same, and nothing becomes a transfer. A stale request, another source,
   * another month, or a source that no longer holds enough writes nothing.
   */
  async cover(
    workspaceId: string,
    userId: string,
    input: BudgetCover,
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockPlan(tx, validWorkspaceId);
      const plan = await this.requirePlan(tx, validWorkspaceId);
      if (plan.revision !== input.expectedRevision) {
        throw conflict('The plan changed; read it again');
      }
      const month = monthOf(await this.todayIn(tx, timezone));
      if (monthOf(input.periodStart) !== month) {
        throw conflict('The offer belongs to another month');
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
          budgetPeriod(month),
          timezone,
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
   * The workspaces that have a budget plan, whose jars the planning run checks
   * for an alert. This is the budget's one query across workspaces (ADR-034): it
   * selects ids and nothing else. The other modules with background work have one
   * of their own.
   */
  async workspacesWithPlan(): Promise<string[]> {
    const rows = await this.db
      .select({ workspaceId: budgetPlans.workspaceId })
      .from(budgetPlans)
      .orderBy(asc(budgetPlans.workspaceId));
    return rows.map((row) => row.workspaceId);
  }
}
