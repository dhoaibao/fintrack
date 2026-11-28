import {
  idSchema,
  type CreateTransactionInput,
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
import { and, desc, eq, gte, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WalletService } from '../wallet/wallet.service.js';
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
  };
}

function validationError(path: string[], message: string): AppError {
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

  private async validateReferences(
    workspaceId: string,
    input: CreateTransactionInput,
    tx: Tx,
  ): Promise<void> {
    const walletIdsToCheck =
      input.kind === 'transfer'
        ? [input.walletId, input.toWalletId]
        : [input.walletId];
    const foundWallets = await this.walletService.findIdsInWorkspace(
      workspaceId,
      walletIdsToCheck,
      tx,
    );

    if (!foundWallets.has(input.walletId)) {
      throw validationError(['walletId'], 'Wallet does not exist in workspace');
    }
    if (input.kind === 'transfer') {
      if (!foundWallets.has(input.toWalletId)) {
        throw validationError(
          ['toWalletId'],
          'Target wallet does not exist in workspace',
        );
      }
      return;
    }

    const category = await this.categoryService.findInWorkspace(
      workspaceId,
      input.categoryId,
      tx,
    );
    if (!category) {
      throw validationError(
        ['categoryId'],
        'Category does not exist in workspace',
      );
    }
    if (category.kind !== input.kind) {
      throw validationError(
        ['categoryId'],
        'Category kind does not match transaction kind',
      );
    }
  }

  async create(
    workspaceId: string,
    input: CreateTransactionInput,
  ): Promise<Transaction> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.validateReferences(validWorkspaceId, input, tx);

      const [inserted] = await tx
        .insert(transactions)
        .values({
          workspaceId: validWorkspaceId,
          kind: input.kind,
          amount: input.amount,
          walletId: input.walletId,
          toWalletId: input.kind === 'transfer' ? input.toWalletId : null,
          categoryId: input.kind === 'transfer' ? null : input.categoryId,
          occurredAt: new Date(input.occurredAt),
          title: input.title ?? null,
          note: input.note ?? null,
        })
        .returning();

      let insertedSplit: typeof transactionSplits.$inferSelect | null = null;
      if (input.kind === 'expense' && input.split) {
        const [splitRow] = await tx
          .insert(transactionSplits)
          .values({
            transactionId: inserted!.id,
            workspaceId: validWorkspaceId,
            totalAmount: input.split.totalAmount,
            peopleCount: input.split.peopleCount,
            myShare: input.amount,
          })
          .returning();
        insertedSplit = splitRow ?? null;
      }

      return toTransaction({ tx: inserted!, split: insertedSplit });
    });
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
        .select({ id: transactions.id })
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

      await this.validateReferences(validWorkspaceId, input, tx);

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

      const [restored] = await tx
        .update(transactions)
        .set({ deletedAt: null })
        .where(
          and(
            eq(transactions.workspaceId, validWorkspaceId),
            eq(transactions.id, validTxId),
          ),
        )
        .returning();

      return toTransaction({ tx: restored!, split: existing.split });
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
