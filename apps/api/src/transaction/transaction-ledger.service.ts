import { ADJUSTMENT_TITLES, idSchema, type Language } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { transactions } from './transaction.schema.js';

/**
 * What a transaction does to the wallet in its `wallet_id`: money in is plus,
 * money out is minus. The wallet that a transfer goes into is read apart.
 */
const signedAmount = sql`case when ${transactions.kind} in ('income', 'adjustment_in') then ${transactions.amount} when ${transactions.kind} in ('expense', 'transfer', 'adjustment_out') then -${transactions.amount} end`;

@Injectable()
export class TransactionLedgerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Computes signed net flow per wallet from non-deleted transactions: +amount
   * for income, incoming transfers, and adjustments up, -amount for expense,
   * outgoing transfers, and adjustments down.
   */
  async getWalletNetFlows(
    workspaceId: string,
    /** Counts only what happened before `day` on the workspace's clock. */
    before?: { day: string; timezone: string },
  ): Promise<Map<string, bigint>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const flows = new Map<string, bigint>();
    const earlier =
      before &&
      lt(
        transactions.occurredAt,
        sql`(${before.day}::date::timestamp at time zone ${before.timezone})`,
      );

    const primaryRows = await this.db
      .select({
        walletId: transactions.walletId,
        delta: sql<string>`coalesce(sum(${signedAmount}), 0)::int8`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
          earlier,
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
          earlier,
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
        delta: sql<string>`coalesce(sum(case when ${transactions.toWalletId} = ${id} then ${transactions.amount} else ${signedAmount} end), 0)::int8`,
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
        // numeric, so that many entries cannot overflow a sum.
        income: sql<string>`coalesce(sum(case when ${transactions.kind} = 'income' then ${transactions.amount} else 0 end), 0)`,
        expense: sql<string>`coalesce(sum(case when ${transactions.kind} = 'expense' then ${transactions.amount} else 0 end), 0)`,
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

  /**
   * Records, in the caller's transaction, the adjustment that moves a wallet's
   * balance by `difference`: dated now, with no category (ADR-067). The caller
   * holds the wallet and has checked that it may be adjusted.
   */
  async recordAdjustment(
    tx: Tx,
    workspaceId: string,
    walletId: string,
    difference: bigint,
    language: Language,
  ): Promise<void> {
    await tx.insert(transactions).values({
      workspaceId: idSchema.parse(workspaceId),
      kind: difference > 0n ? 'adjustment_in' : 'adjustment_out',
      amount: difference > 0n ? difference : -difference,
      walletId: idSchema.parse(walletId),
      occurredAt: sql`now()`,
      title: ADJUSTMENT_TITLES[language],
      source: 'manual',
    });
  }

  /**
   * What every month of the workspace's clock from `firstMonth` (`YYYY-MM`) on
   * changed the total of the counted wallets by, and all that came before it in
   * one sum. `uncounted` names the wallets outside that total: what they take in
   * and pay out is left out, and a transfer between them and the others moves
   * it. With none, that is what came in minus what went out, adjustments
   * among them, as a transfer changes nothing.
   */
  async getMonthlyNet(
    workspaceId: string,
    firstMonth: string,
    timezone: string,
    uncounted: readonly string[] = [],
  ): Promise<{ before: bigint; byMonth: Map<string, bigint> }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    // Null stands for everything before the first month.
    const month = sql<
      string | null
    >`case when ${transactions.occurredAt} < ((${firstMonth} || '-01')::date::timestamp at time zone ${timezone}) then null else to_char(${transactions.occurredAt} at time zone ${timezone}, 'YYYY-MM') end`;
    let net = signedAmount;
    if (uncounted.length > 0) {
      const ids = [...uncounted];
      const fromOutside = inArray(transactions.walletId, ids);
      const toOutside = inArray(transactions.toWalletId, ids);
      net = sql`case when ${transactions.kind} = 'transfer' then (case when ${toOutside} then 0 else ${transactions.amount} end) - (case when ${fromOutside} then 0 else ${transactions.amount} end) when ${fromOutside} then 0 else ${signedAmount} end`;
    }

    const rows = await this.db
      .select({
        month: month.as('month'),
        net: sql<string>`sum(${net})`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
          inArray(transactions.kind, [
            'income',
            'expense',
            'adjustment_in',
            'adjustment_out',
            ...(uncounted.length > 0 ? (['transfer'] as const) : []),
          ]),
        ),
      )
      // By position: the expression carries parameters, which would not match.
      .groupBy(sql`1`);

    let before = 0n;
    const byMonth = new Map<string, bigint>();
    for (const row of rows) {
      if (row.month === null) before = BigInt(row.net);
      else byMonth.set(row.month, BigInt(row.net));
    }
    return { before, byMonth };
  }

  /**
   * What came in and was spent in each month over a span of days of the
   * workspace's clock, both days included, in every wallet. A transfer and an
   * adjustment are neither. A month without an entry is left out.
   */
  async getMonthlyIncomeAndExpense(
    workspaceId: string,
    span: { start: string; end: string },
    timezone: string,
  ): Promise<Map<string, { income: bigint; expense: bigint }>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await this.db
      .select({
        month:
          sql<string>`to_char(${transactions.occurredAt} at time zone ${timezone}, 'YYYY-MM')`.as(
            'month',
          ),
        income: sql<string>`coalesce(sum(${transactions.amount}) filter (where ${transactions.kind} = 'income'), 0)`,
        expense: sql<string>`coalesce(sum(${transactions.amount}) filter (where ${transactions.kind} = 'expense'), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          isNull(transactions.deletedAt),
          inArray(transactions.kind, ['income', 'expense']),
          gte(
            transactions.occurredAt,
            sql`(${span.start}::date::timestamp at time zone ${timezone})`,
          ),
          lt(
            transactions.occurredAt,
            sql`((${span.end}::date + 1)::timestamp at time zone ${timezone})`,
          ),
        ),
      )
      // By position: the expression carries parameters, which would not match.
      .groupBy(sql`1`);
    return new Map(
      rows.map((row) => [
        row.month,
        { income: BigInt(row.income), expense: BigInt(row.expense) },
      ]),
    );
  }

  /**
   * The income of each category over a span of days of the workspace's clock,
   * both days included. Spending comes from `TransactionService`.
   */
  async sumIncomeByCategory(
    workspaceId: string,
    span: { start: string; end: string },
    timezone: string,
    /** A transaction, so that a write reads what it decides on under its lock. */
    reader: Db | Tx = this.db,
  ): Promise<Map<string, bigint>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await reader
      .select({
        categoryId: transactions.categoryId,
        amount: sql<string>`sum(${transactions.amount})`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, validWorkspaceId),
          eq(transactions.kind, 'income'),
          isNull(transactions.deletedAt),
          gte(
            transactions.occurredAt,
            sql`(${span.start}::date::timestamp at time zone ${timezone})`,
          ),
          lt(
            transactions.occurredAt,
            sql`((${span.end}::date + 1)::timestamp at time zone ${timezone})`,
          ),
        ),
      )
      .groupBy(transactions.categoryId);
    return new Map(
      rows.flatMap((row) =>
        row.categoryId === null ? [] : [[row.categoryId, BigInt(row.amount)]],
      ),
    );
  }
}
