import { idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { goals } from './goal.schema.js';

/**
 * Which wallets hold a goal's money. Apart from `GoalService`, which depends on
 * the budget that asks this.
 */
@Injectable()
export class GoalWalletsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async liveWalletIds(
    workspaceId: string,
    reader: Db | Tx = this.db,
  ): Promise<string[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await reader
      .select({ walletId: goals.walletId })
      .from(goals)
      .where(
        and(eq(goals.workspaceId, validWorkspaceId), isNull(goals.deletedAt)),
      );
    return rows.map((row) => row.walletId);
  }
}
