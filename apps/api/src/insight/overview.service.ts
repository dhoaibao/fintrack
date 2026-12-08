import { idSchema, type GettingStarted, type Overview } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { TransactionLedgerService } from '../transaction/transaction-ledger.service.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';

interface BoundsRow {
  day_start: Date | string;
  day_end: Date | string;
  month_start: Date | string;
  month_end: Date | string;
}

@Injectable()
export class OverviewService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly walletService: WalletService,
    private readonly ledger: TransactionLedgerService,
    private readonly transactionService: TransactionService,
  ) {}

  /** What the getting-started card needs from the server (ADR-083). */
  async getGettingStarted(workspaceId: string): Promise<GettingStarted> {
    return {
      transaction: await this.transactionService.hasAny(workspaceId),
    };
  }

  async getOverview(
    workspaceId: string,
    now: Date = new Date(),
  ): Promise<Overview> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const nowIso = now.toISOString();

    const boundsResult = await this.db.execute(sql`
      select
        (date_trunc('day', ${nowIso}::timestamptz at time zone ${timezone}) at time zone ${timezone}) as day_start,
        ((date_trunc('day', ${nowIso}::timestamptz at time zone ${timezone}) + interval '1 day') at time zone ${timezone}) as day_end,
        (date_trunc('month', ${nowIso}::timestamptz at time zone ${timezone}) at time zone ${timezone}) as month_start,
        ((date_trunc('month', ${nowIso}::timestamptz at time zone ${timezone}) + interval '1 month') at time zone ${timezone}) as month_end
    `);

    const bounds = boundsResult.rows[0] as unknown as BoundsRow | undefined;
    if (!bounds) {
      throw new Error('Failed to compute workspace time bounds');
    }

    const dayStart = new Date(bounds.day_start);
    const dayEnd = new Date(bounds.day_end);
    const monthStart = new Date(bounds.month_start);
    const monthEnd = new Date(bounds.month_end);

    const [wallets, monthTotals, todayTransactions] = await Promise.all([
      this.walletService.listWithBalances(validWorkspaceId),
      this.ledger.getIncomeAndExpenseInRange(
        validWorkspaceId,
        monthStart,
        monthEnd,
      ),
      this.transactionService.listInUtcRange(
        validWorkspaceId,
        dayStart,
        dayEnd,
      ),
    ]);

    // A wallet that is not counted is in no total of assets (ADR-065).
    const totalAssets = wallets.reduce(
      (sum, wallet) => (wallet.includeInNetWorth ? sum + wallet.balance : sum),
      0n,
    );

    return {
      totalAssets,
      monthIncome: monthTotals.income,
      monthExpense: monthTotals.expense,
      todayTransactions,
    };
  }
}
