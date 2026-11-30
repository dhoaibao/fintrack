import { idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, isNull, lt, or, sql } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { transactions } from './transaction.schema.js';

@Injectable()
export class TransactionLedgerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Computes signed net flow per wallet from non-deleted transactions:
   * +amount for income and incoming transfers, -amount for expense and outgoing transfers.
   */
  async getWalletNetFlows(workspaceId: string): Promise<Map<string, bigint>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const flows = new Map<string, bigint>();

    const primaryRows = await this.db
      .select({
        walletId: transactions.walletId,
        delta: sql<string>`coalesce(sum(case when ${transactions.kind} = 'income' then ${transactions.amount} else -${transactions.amount} end), 0)::int8`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
        ),
      )
      .groupBy(transactions.walletId);

    for (const row of primaryRows) {
      flows.set(row.walletId, BigInt(row.delta));
    }

    const incomingTransfers = await this.db
      .select({
        walletId: transactions.toWalletId,
        delta: sql<string>`coalesce(sum(${transactions.amount}), 0)::int8`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'transfer'),
          isNull(transactions.deletedAt),
        ),
      )
      .groupBy(transactions.toWalletId);

    for (const row of incomingTransfers) {
      if (!row.walletId) continue;
      flows.set(
        row.walletId,
        (flows.get(row.walletId) ?? 0n) + BigInt(row.delta),
      );
    }

    return flows;
  }

  /** The net flow of one wallet, counted as `getWalletNetFlows` counts it. */
  async getNetFlowOf(
    workspaceId: string,
    walletId: string,
    reader: Db | Tx = this.db,
  ): Promise<bigint> {
    const id = idSchema.parse(walletId);
    const [row] = await reader
      .select({
        delta: sql<string>`coalesce(sum(case when ${transactions.toWalletId} = ${id} then ${transactions.amount} when ${transactions.kind} = 'income' then ${transactions.amount} else -${transactions.amount} end), 0)::int8`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, idSchema.parse(workspaceId)),
          isNull(transactions.deletedAt),
          or(eq(transactions.walletId, id), eq(transactions.toWalletId, id)),
        ),
      );
    return BigInt(row?.delta ?? '0');
  }

  async getIncomeAndExpenseInRange(
    workspaceId: string,
    startInclusive: Date,
    endExclusive: Date,
  ): Promise<{ income: bigint; expense: bigint }> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    const [row] = await this.db
      .select({
        income: sql<string>`coalesce(sum(case when ${transactions.kind} = 'income' then ${transactions.amount} else 0 end), 0)::int8`,
        expense: sql<string>`coalesce(sum(case when ${transactions.kind} = 'expense' then ${transactions.amount} else 0 end), 0)::int8`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
          gte(transactions.occurredAt, startInclusive),
          lt(transactions.occurredAt, endExclusive),
        ),
      );

    return {
      income: BigInt(row?.income ?? '0'),
      expense: BigInt(row?.expense ?? '0'),
    };
  }
}
