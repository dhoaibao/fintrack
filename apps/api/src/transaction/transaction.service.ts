import {
  idSchema,
  isAdjustment,
  type BudgetPeriod,
  type CreateTransactionInput,
  type SavedItem,
  type Transaction,
  type TransactionDay,
  type TransactionFilter,
  type TransactionSplit,
  type UpdateTransactionInput,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WALLET_ARCHIVED, WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { transactionSplits, transactions } from './transaction.schema.js';

interface JoinedRow {
  tx: typeof transactions.$inferSelect;
  split: typeof transactionSplits.$inferSelect | null;
  localDay?: string;
}

function toTransaction(row: JoinedRow): Transaction {
  const split: TransactionSplit | null = row.split
    ? {
        totalAmount: row.split.totalAmount,
        peopleCount: row.split.peopleCount,
        myShare: row.split.myShare,
      }
    : null;

  return {
    id: row.tx.id,
    kind: row.tx.kind,
    amount: row.tx.amount,
    walletId: row.tx.walletId,
    toWalletId: row.tx.toWalletId,
    categoryId: row.tx.categoryId,
    occurredAt: row.tx.occurredAt.toISOString(),
    title: row.tx.title,
    note: row.tx.note,
    split,
    source: row.tx.source,
  };
}

type ErrorPath = (string | number)[];

/** The wallets and the category that an entry or a rule names. */
export type ReferenceInput =
  | { kind: 'transfer'; walletId: string; toWalletId: string }
  | { kind: 'expense' | 'income'; walletId: string; categoryId: string };

export interface InvalidReference {
  field: 'walletId' | 'toWalletId' | 'categoryId';
  message: string;
}

function removedByParseUndoError(): AppError {
  return new AppError(
    'CONFLICT',
    HttpStatus.CONFLICT,
    'The quick-add entry of this transaction was undone',
  );
}

function validationError(path: ErrorPath, message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path, message }],
  );
}

@Injectable()
export class TransactionService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly walletService: WalletService,
    private readonly categoryService: CategoryService,
    private readonly workspaceAccess: WorkspaceAccessService,
  ) {}

  private parseTransactionId(transactionId: string): string {
    const parsed = idSchema.safeParse(transactionId);
    if (!parsed.success) {
      throw new NotFoundException();
    }
    return parsed.data;
  }

  /**
   * What is wrong with the wallets or the category that `input` names, or null.
   * `field` is the field of `input` at fault. An archived wallet is at fault
   * unless it is among `kept`, the wallets that the row to write already holds.
   */
  async findInvalidReference(
    workspaceId: string,
    input: ReferenceInput,
    tx: Tx,
    kept: readonly (string | null)[] = [],
  ): Promise<InvalidReference | null> {
    const walletIdsToCheck =
      input.kind === 'transfer'
        ? [input.walletId, input.toWalletId]
        : [input.walletId];
    const foundWallets = await this.walletService.findForWrite(
      workspaceId,
      walletIdsToCheck,
      tx,
    );
    const closed = (walletId: string) =>
      foundWallets.get(walletId)!.archived && !kept.includes(walletId);

    if (!foundWallets.has(input.walletId)) {
      return {
        field: 'walletId',
        message: 'Wallet does not exist in workspace',
      };
    }
    if (input.kind === 'transfer' && !foundWallets.has(input.toWalletId)) {
      return {
        field: 'toWalletId',
        message: 'Target wallet does not exist in workspace',
      };
    }
    if (closed(input.walletId)) {
      return { field: 'walletId', message: WALLET_ARCHIVED };
    }
    if (input.kind === 'transfer') {
      return closed(input.toWalletId)
        ? { field: 'toWalletId', message: WALLET_ARCHIVED }
        : null;
    }

    const category = await this.categoryService.findInWorkspace(
      workspaceId,
      input.categoryId,
      tx,
    );
    if (!category) {
      return {
        field: 'categoryId',
        message: 'Category does not exist in workspace',
      };
    }
    return category.kind === input.kind
      ? null
      : {
          field: 'categoryId',
          message: 'Category kind does not match transaction kind',
        };
  }

  /** Refuses `input` as a manual entry is refused. */
  async validateReferences(
    workspaceId: string,
    input: ReferenceInput,
    tx: Tx,
    /** Where `input` is in the request, for the path of an error. */
    at: ErrorPath = [],
    kept: readonly (string | null)[] = [],
  ): Promise<void> {
    const invalid = await this.findInvalidReference(
      workspaceId,
      input,
      tx,
      kept,
    );
    if (invalid) {
      throw validationError([...at, invalid.field], invalid.message);
    }
  }

  private async insert(
    tx: Tx,
    workspaceId: string,
    input: CreateTransactionInput,
    quickAddParseId: string | null = null,
  ): Promise<Transaction> {
    const [inserted] = await tx
      .insert(transactions)
      .values({
        workspaceId,
        kind: input.kind,
        amount: input.amount,
        walletId: input.walletId,
        toWalletId: input.kind === 'transfer' ? input.toWalletId : null,
        categoryId: input.kind === 'transfer' ? null : input.categoryId,
        occurredAt: new Date(input.occurredAt),
        title: input.title ?? null,
        note: input.note ?? null,
        source: quickAddParseId === null ? 'manual' : 'quick_add',
        aiParseId: quickAddParseId,
      })
      .returning();

    let insertedSplit: typeof transactionSplits.$inferSelect | null = null;
    if (input.kind === 'expense' && input.split) {
      const [splitRow] = await tx
        .insert(transactionSplits)
        .values({
          transactionId: inserted!.id,
          workspaceId,
          totalAmount: input.split.totalAmount,
          peopleCount: input.split.peopleCount,
          myShare: input.amount,
        })
        .returning();
      insertedSplit = splitRow ?? null;
    }

    return toTransaction({ tx: inserted!, split: insertedSplit });
  }

  async create(
    workspaceId: string,
    input: CreateTransactionInput,
  ): Promise<Transaction> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.validateReferences(validWorkspaceId, input, tx);
      return this.insert(tx, validWorkspaceId, input);
    });
  }

  /**
   * The instant that the manual form stores for a chosen date: that date at the
   * current time, to the minute, in the workspace timezone.
   */
  private async atCurrentTime(
    tx: Tx,
    date: string,
    timezone: string,
  ): Promise<string> {
    const result = await tx.execute(sql`
      select (${date}::date + date_trunc('minute', now() at time zone ${timezone})::time)
        at time zone ${timezone} as instant
    `);
    const row = result.rows[0] as { instant: Date | string } | undefined;
    if (!row) {
      throw new Error('Failed to compute the time of a transaction');
    }
    return new Date(row.instant).toISOString();
  }

  /**
   * Creates the saved items of one quick-add parse in the caller's transaction,
   * in their order, each checked as a manual transaction is. An error names the
   * item as `items.N`, by its position in `items`. The items must already have
   * passed `savedItemSchema`.
   */
  async createFromQuickAdd(
    tx: Tx,
    workspaceId: string,
    parse: { id: string; timezone: string },
    items: readonly SavedItem[],
    topLevelErrors = false,
  ): Promise<Transaction[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const parseId = idSchema.parse(parse.id);

    const created: Transaction[] = [];
    for (const [position, item] of items.entries()) {
      const common = {
        amount: item.amount,
        walletId: item.walletId,
        categoryId: item.categoryId,
        occurredAt: await this.atCurrentTime(
          tx,
          item.occurredAt,
          parse.timezone,
        ),
        title: item.title ?? undefined,
      };
      const input: CreateTransactionInput =
        item.kind === 'expense'
          ? { kind: item.kind, ...common, split: item.split ?? undefined }
          : { kind: item.kind, ...common };
      await this.validateReferences(
        validWorkspaceId,
        input,
        tx,
        topLevelErrors ? [] : ['items', position],
      );
      created.push(await this.insert(tx, validWorkspaceId, input, parseId));
    }
    return created;
  }

  /**
   * The transaction of one due date of a recurring rule, in the caller's
   * transaction, at 00:00 of that day in the workspace timezone. The template
   * must have passed `findInvalidReference`. Returns false when the rule
   * already has a row for the date, deleted ones included.
   */
  async createRecurring(
    tx: Tx,
    workspaceId: string,
    due: { ruleId: string; date: string; timezone: string },
    template: {
      kind: 'expense' | 'income';
      amount: bigint;
      walletId: string;
      categoryId: string;
      title: string | null;
      note: string | null;
    },
  ): Promise<boolean> {
    const inserted = await tx
      .insert(transactions)
      .values({
        workspaceId: idSchema.parse(workspaceId),
        kind: template.kind,
        amount: template.amount,
        walletId: template.walletId,
        categoryId: template.categoryId,
        occurredAt: sql`(${due.date}::date::timestamp at time zone ${due.timezone})`,
        title: template.title,
        note: template.note,
        source: 'recurring',
        recurringRuleId: idSchema.parse(due.ruleId),
        recurringOn: due.date,
      })
      .onConflictDoNothing({
        target: [
          transactions.workspaceId,
          transactions.recurringRuleId,
          transactions.recurringOn,
        ],
      })
      .returning({ id: transactions.id });
    return inserted.length > 0;
  }

  /**
   * A transfer into or out of a goal, in the caller's transaction, with source
   * `transfer` (ADR-036). It is dated now, or at 00:00 of `due.date` in the
   * workspace timezone. The caller has checked both wallets. Returns its id.
   */
  async createGoalTransfer(
    tx: Tx,
    workspaceId: string,
    transfer: { amount: bigint; walletId: string; toWalletId: string },
    due?: { date: string; timezone: string },
  ): Promise<string> {
    const [inserted] = await tx
      .insert(transactions)
      .values({
        workspaceId: idSchema.parse(workspaceId),
        kind: 'transfer',
        amount: transfer.amount,
        walletId: idSchema.parse(transfer.walletId),
        toWalletId: idSchema.parse(transfer.toWalletId),
        occurredAt: due
          ? sql`(${due.date}::date::timestamp at time zone ${due.timezone})`
          : sql`now()`,
        source: 'transfer',
      })
      .returning({ id: transactions.id });
    return inserted!.id;
  }

  /**
   * A titled transfer between two wallets, dated now, in the caller's
   * transaction, with source `transfer` (ADR-040). Both wallets must be in the
   * workspace, as for a manual transfer. Returns its id.
   */
  async createTransfer(
    tx: Tx,
    workspaceId: string,
    transfer: {
      title: string;
      amount: bigint;
      walletId: string;
      toWalletId: string;
    },
  ): Promise<string> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.validateReferences(
      validWorkspaceId,
      {
        kind: 'transfer',
        walletId: transfer.walletId,
        toWalletId: transfer.toWalletId,
      },
      tx,
    );
    const [inserted] = await tx
      .insert(transactions)
      .values({
        workspaceId: validWorkspaceId,
        kind: 'transfer',
        amount: transfer.amount,
        walletId: transfer.walletId,
        toWalletId: transfer.toWalletId,
        occurredAt: sql`now()`,
        title: transfer.title,
        source: 'transfer',
      })
      .returning({ id: transactions.id });
    return inserted!.id;
  }

  /**
   * One payment of a debt, dated now, in the caller's transaction (ADR-037): a
   * transfer into a card's wallet with source `transfer`, or a loan's expense,
   * entered as a manual one is. The caller has checked the paying wallet. A bad
   * category is refused. Returns its id.
   */
  async createDebtPayment(
    tx: Tx,
    workspaceId: string,
    payment: { title: string; amount: bigint; walletId: string } & (
      { toWalletId: string } | { categoryId: string }
    ),
  ): Promise<string> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const toCard = 'toWalletId' in payment;
    if (!toCard) {
      await this.validateReferences(
        validWorkspaceId,
        {
          kind: 'expense',
          walletId: payment.walletId,
          categoryId: payment.categoryId,
        },
        tx,
      );
    }
    const [inserted] = await tx
      .insert(transactions)
      .values({
        workspaceId: validWorkspaceId,
        kind: toCard ? 'transfer' : 'expense',
        amount: payment.amount,
        walletId: payment.walletId,
        toWalletId: toCard ? payment.toWalletId : null,
        categoryId: toCard ? null : payment.categoryId,
        occurredAt: sql`now()`,
        title: payment.title,
        source: toCard ? 'transfer' : 'manual',
      })
      .returning({ id: transactions.id });
    return inserted!.id;
  }

  /**
   * An expense of a Trả sau purchase, in the caller's transaction (ADR-077):
   * on the debt's wallet, dated the completion day at the current time as the
   * manual form dates one, checked as a manual expense is. A bad category is
   * refused on `categoryField`, the request field that named it. Returns its id.
   */
  async createDebtPurchase(
    tx: Tx,
    workspaceId: string,
    expense: {
      title: string;
      amount: bigint;
      walletId: string;
      categoryId: string;
      day: string;
      timezone: string;
    },
    categoryField: 'categoryId' | 'feeCategoryId' = 'categoryId',
  ): Promise<string> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const invalid = await this.findInvalidReference(
      validWorkspaceId,
      {
        kind: 'expense',
        walletId: expense.walletId,
        categoryId: expense.categoryId,
      },
      tx,
    );
    if (invalid) {
      throw validationError(
        [invalid.field === 'categoryId' ? categoryField : invalid.field],
        invalid.message,
      );
    }
    const [inserted] = await tx
      .insert(transactions)
      .values({
        workspaceId: validWorkspaceId,
        kind: 'expense',
        amount: expense.amount,
        walletId: expense.walletId,
        toWalletId: null,
        categoryId: expense.categoryId,
        occurredAt: new Date(
          await this.atCurrentTime(tx, expense.day, expense.timezone),
        ),
        title: expense.title,
        source: 'manual',
      })
      .returning({ id: transactions.id });
    return inserted!.id;
  }

  /**
   * The non-deleted expenses among `transactionIds`, newest first, with the
   * workspace day of each.
   */
  async listLiveExpensesAmong(
    workspaceId: string,
    transactionIds: readonly string[],
    timezone: string,
    reader: Db | Tx = this.db,
  ): Promise<
    { id: string; amount: bigint; categoryId: string | null; day: string }[]
  > {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const ids = transactionIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return [];
    return reader
      .select({
        id: transactions.id,
        amount: transactions.amount,
        categoryId: transactions.categoryId,
        day: sql<string>`to_char(${transactions.occurredAt} at time zone ${timezone}, 'YYYY-MM-DD')`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'expense'),
          isNull(transactions.deletedAt),
          inArray(transactions.id, ids),
        ),
      )
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      );
  }

  /**
   * The non-deleted transfers into any of `walletIds`, newest first, with the
   * workspace day of each.
   */
  async listTransfersInto(
    workspaceId: string,
    walletIds: readonly string[],
    timezone: string,
    reader: Db | Tx = this.db,
  ): Promise<{ toWalletId: string; amount: bigint; day: string }[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const ids = walletIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return [];
    const rows = await reader
      .select({
        toWalletId: transactions.toWalletId,
        amount: transactions.amount,
        day: sql<string>`to_char(${transactions.occurredAt} at time zone ${timezone}, 'YYYY-MM-DD')`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'transfer'),
          isNull(transactions.deletedAt),
          inArray(transactions.toWalletId, ids),
        ),
      )
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      );
    return rows.flatMap((row) =>
      row.toWalletId === null ? [] : [{ ...row, toWalletId: row.toWalletId }],
    );
  }

  /** The latest non-deleted transfers into or out of any of `walletIds`. */
  async listLatestTransfersOf(
    workspaceId: string,
    walletIds: readonly string[],
    limit: number,
    reader: Db | Tx = this.db,
  ): Promise<
    {
      id: string;
      amount: bigint;
      walletId: string;
      toWalletId: string;
      occurredAt: Date;
    }[]
  > {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const ids = walletIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return [];
    const rows = await reader
      .select({
        id: transactions.id,
        amount: transactions.amount,
        walletId: transactions.walletId,
        toWalletId: transactions.toWalletId,
        occurredAt: transactions.occurredAt,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'transfer'),
          isNull(transactions.deletedAt),
          or(
            inArray(transactions.walletId, ids),
            inArray(transactions.toWalletId, ids),
          ),
        ),
      )
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      )
      .limit(limit);
    // A transfer always names a target wallet, which the type does not say.
    return rows.flatMap((row) =>
      row.toWalletId === null ? [] : [{ ...row, toWalletId: row.toWalletId }],
    );
  }

  /**
   * Soft-deletes the transactions of a parse for good: `undo` restores none of
   * them again, also not one that was deleted on its own before.
   */
  async removeQuickAdd(
    tx: Tx,
    workspaceId: string,
    parseId: string,
  ): Promise<void> {
    await tx
      .update(transactions)
      .set({
        deletedAt: sql`coalesce(${transactions.deletedAt}, now())`,
        removedByParseUndo: true,
      })
      .where(
        and(
          eq(transactions.workspaceId, idSchema.parse(workspaceId)),
          eq(transactions.aiParseId, idSchema.parse(parseId)),
        ),
      );
  }

  /** Whether the workspace has a transaction that is not deleted, of any kind. */
  async hasAny(workspaceId: string): Promise<boolean> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await this.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async get(workspaceId: string, transactionId: string): Promise<Transaction> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validTxId = this.parseTransactionId(transactionId);

    const [row] = await this.db
      .select({ tx: transactions, split: transactionSplits })
      .from(transactions)
      .leftJoin(
        transactionSplits,
        and(
          eq(transactionSplits.workspaceId, transactions.workspaceId),
          eq(transactionSplits.transactionId, transactions.id),
        ),
      )
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.id, validTxId),
          isNull(transactions.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException();
    }
    return toTransaction(row);
  }

  async replace(
    workspaceId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<Transaction> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validTxId = this.parseTransactionId(transactionId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [existing] = await tx
        .select({
          kind: transactions.kind,
          walletId: transactions.walletId,
          toWalletId: transactions.toWalletId,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
            isNull(transactions.deletedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundException();
      }

      // An adjustment records what a balance was set to: it is deleted, never
      // edited (ADR-067).
      if (isAdjustment(existing.kind)) {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'A balance adjustment cannot be edited',
        );
      }

      // An edit may keep an archived wallet that the transaction already holds.
      await this.validateReferences(
        validWorkspaceId,
        input,
        tx,
        [],
        [existing.walletId, existing.toWalletId],
      );

      const [updated] = await tx
        .update(transactions)
        .set({
          kind: input.kind,
          amount: input.amount,
          walletId: input.walletId,
          toWalletId: input.kind === 'transfer' ? input.toWalletId : null,
          categoryId: input.kind === 'transfer' ? null : input.categoryId,
          occurredAt: new Date(input.occurredAt),
          title: input.title ?? null,
          note: input.note ?? null,
        })
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
            isNull(transactions.deletedAt),
          ),
        )
        .returning();

      if (!updated) {
        throw new NotFoundException();
      }

      await tx
        .delete(transactionSplits)
        .where(
          and(
            eq(transactionSplits.workspaceId, validWorkspaceId),
            eq(transactionSplits.transactionId, validTxId),
          ),
        );

      let updatedSplit: typeof transactionSplits.$inferSelect | null = null;
      if (input.kind === 'expense' && input.split) {
        const [splitRow] = await tx
          .insert(transactionSplits)
          .values({
            transactionId: validTxId,
            workspaceId: validWorkspaceId,
            totalAmount: input.split.totalAmount,
            peopleCount: input.split.peopleCount,
            myShare: input.amount,
          })
          .returning();
        updatedSplit = splitRow ?? null;
      }

      return toTransaction({ tx: updated, split: updatedSplit });
    });
  }

  async softDelete(workspaceId: string, transactionId: string): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validTxId = this.parseTransactionId(transactionId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [deleted] = await tx
        .update(transactions)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
            isNull(transactions.deletedAt),
          ),
        )
        .returning({ id: transactions.id });

      if (!deleted) {
        throw new NotFoundException();
      }
    });
  }

  async undo(workspaceId: string, transactionId: string): Promise<Transaction> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validTxId = this.parseTransactionId(transactionId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [existing] = await tx
        .select({ tx: transactions, split: transactionSplits })
        .from(transactions)
        .leftJoin(
          transactionSplits,
          and(
            eq(transactionSplits.workspaceId, transactions.workspaceId),
            eq(transactionSplits.transactionId, transactions.id),
          ),
        )
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundException();
      }

      if (existing.tx.deletedAt === null) {
        return toTransaction(existing);
      }
      if (existing.tx.removedByParseUndo) {
        throw removedByParseUndoError();
      }

      const [restored] = await tx
        .update(transactions)
        .set({ deletedAt: null })
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
            // Checked again by the write: the parse can be undone after the
            // read above, and the write then waits for that undo.
            eq(transactions.removedByParseUndo, false),
          ),
        )
        .returning();

      if (!restored) {
        throw removedByParseUndoError();
      }

      return toTransaction({ tx: restored, split: existing.split });
    });
  }

  async list(
    workspaceId: string,
    filter: TransactionFilter = {},
  ): Promise<TransactionDay[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    const conditions: SQL[] = [
      eq(transactions.workspaceId, validWorkspaceId),
      isNull(transactions.deletedAt),
    ];

    if (filter.kind) {
      conditions.push(eq(transactions.kind, filter.kind));
    }
    if (filter.walletId) {
      const walletMatch = or(
        eq(transactions.walletId, filter.walletId),
        eq(transactions.toWalletId, filter.walletId),
      );
      if (walletMatch) {
        conditions.push(walletMatch);
      }
    }
    if (filter.categoryId) {
      conditions.push(eq(transactions.categoryId, filter.categoryId));
    }
    if (filter.from) {
      conditions.push(
        gte(
          transactions.occurredAt,
          sql`(${filter.from}::date::timestamp at time zone ${timezone})`,
        ),
      );
    }
    if (filter.to) {
      conditions.push(
        lt(
          transactions.occurredAt,
          sql`((${filter.to}::date + 1)::timestamp at time zone ${timezone})`,
        ),
      );
    }

    const rows = await this.db
      .select({
        tx: transactions,
        split: transactionSplits,
        localDay: sql<string>`to_char(${transactions.occurredAt} at time zone ${timezone}, 'YYYY-MM-DD')`,
      })
      .from(transactions)
      .leftJoin(
        transactionSplits,
        and(
          eq(transactionSplits.workspaceId, transactions.workspaceId),
          eq(transactionSplits.transactionId, transactions.id),
        ),
      )
      .where(and(...conditions))
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      );

    const daysByDate = new Map<string, TransactionDay>();
    for (const row of rows) {
      let day = daysByDate.get(row.localDay);
      if (!day) {
        day = {
          date: row.localDay,
          income: 0n,
          expense: 0n,
          transactions: [],
        };
        daysByDate.set(row.localDay, day);
      }

      if (row.tx.kind === 'income') {
        day.income += row.tx.amount;
      } else if (row.tx.kind === 'expense') {
        day.expense += row.tx.amount;
      }
      day.transactions.push(toTransaction(row));
    }

    return Array.from(daysByDate.values());
  }

  /**
   * The non-deleted expenses of a local date period, summed per category, for
   * the budget to group them by its own mapping. A transfer and an income are
   * not spending, and a split counts with the part that the workspace paid.
   */
  async sumExpensesByCategory(
    workspaceId: string,
    period: BudgetPeriod,
    timezone: string,
    reader: Db | Tx = this.db,
  ): Promise<Map<string, bigint>> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    const rows = await reader
      .select({
        categoryId: transactions.categoryId,
        // numeric, so a period of many entries cannot overflow a sum
        amount: sql<string>`sum(${transactions.amount})`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'expense'),
          isNull(transactions.deletedAt),
          isNotNull(transactions.categoryId),
          gte(
            transactions.occurredAt,
            sql`(${period.start}::date::timestamp at time zone ${timezone})`,
          ),
          lt(
            transactions.occurredAt,
            sql`((${period.end}::date + 1)::timestamp at time zone ${timezone})`,
          ),
        ),
      )
      .groupBy(transactions.categoryId);

    const spending = new Map<string, bigint>();
    for (const row of rows) {
      if (row.categoryId !== null) {
        spending.set(row.categoryId, BigInt(row.amount));
      }
    }
    return spending;
  }

  /**
   * What the transfers of a period moved into `walletIds`, less what they moved
   * out of them: below zero when more left than came, and nothing for one
   * between two of them. A transfer that the system itself made under one of
   * `exceptTitles` is left out.
   */
  async sumNetTransfersInto(
    workspaceId: string,
    walletIds: readonly string[],
    period: BudgetPeriod,
    timezone: string,
    exceptTitles: readonly string[],
    reader: Db | Tx = this.db,
  ): Promise<bigint> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const ids = walletIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return 0n;
    const into = inArray(transactions.toWalletId, ids);
    const outOf = inArray(transactions.walletId, ids);

    const [row] = await reader
      .select({
        net: sql<string>`coalesce(sum(case when ${into} then ${transactions.amount} else 0 end), 0) - coalesce(sum(case when ${outOf} then ${transactions.amount} else 0 end), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'transfer'),
          isNull(transactions.deletedAt),
          or(into, outOf),
          exceptTitles.length > 0
            ? or(
                ne(transactions.source, 'transfer'),
                isNull(transactions.title),
                notInArray(transactions.title, [...exceptTitles]),
              )
            : undefined,
          gte(
            transactions.occurredAt,
            sql`(${period.start}::date::timestamp at time zone ${timezone})`,
          ),
          lt(
            transactions.occurredAt,
            sql`((${period.end}::date + 1)::timestamp at time zone ${timezone})`,
          ),
        ),
      );
    return BigInt(row!.net);
  }

  /** The most recent income in one of `categoryIds`, and its category. */
  async findLatestIncome(
    workspaceId: string,
    categoryIds: readonly string[],
    reader: Db | Tx = this.db,
  ): Promise<{
    amount: bigint;
    occurredAt: Date;
    categoryId: string;
  } | null> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validCategoryIds = categoryIds.map((id) => idSchema.parse(id));
    if (validCategoryIds.length === 0) return null;

    const [row] = await reader
      .select({
        amount: transactions.amount,
        occurredAt: transactions.occurredAt,
        categoryId: transactions.categoryId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'income'),
          isNull(transactions.deletedAt),
          inArray(transactions.categoryId, validCategoryIds),
        ),
      )
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      )
      .limit(1);

    if (!row || row.categoryId === null) return null;
    return {
      amount: row.amount,
      occurredAt: row.occurredAt,
      categoryId: row.categoryId,
    };
  }

  async listInUtcRange(
    workspaceId: string,
    startInclusive: Date,
    endExclusive: Date,
  ): Promise<Transaction[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    const rows = await this.db
      .select({ tx: transactions, split: transactionSplits })
      .from(transactions)
      .leftJoin(
        transactionSplits,
        and(
          eq(transactionSplits.workspaceId, transactions.workspaceId),
          eq(transactionSplits.transactionId, transactions.id),
        ),
      )
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
          gte(transactions.occurredAt, startInclusive),
          lt(transactions.occurredAt, endExclusive),
        ),
      )
      .orderBy(
        desc(transactions.occurredAt),
        desc(transactions.createdAt),
        desc(transactions.id),
      );

    return rows.map(toTransaction);
  }
}
