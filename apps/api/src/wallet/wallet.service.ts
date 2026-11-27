import {
  idSchema,
  type CreateWalletInput,
  type Wallet,
} from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionLedgerService } from '../transaction/transaction-ledger.service.js';
import { wallets } from './wallet.schema.js';

@Injectable()
export class WalletService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly ledger: TransactionLedgerService,
  ) {}

  async createDefaultWallet(tx: Tx, workspaceId: string) {
    const [wallet] = await tx
      .insert(wallets)
      .values({
        workspaceId,
        type: 'cash',
        name: 'Tiền mặt',
        openingBalance: 0n,
        creditLimit: null,
      })
      .returning();
    return wallet!;
  }

  async listWithBalances(workspaceId: string): Promise<Wallet[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [rows, flows] = await Promise.all([
      this.db
        .select({
          id: wallets.id,
          type: wallets.type,
          name: wallets.name,
          openingBalance: wallets.openingBalance,
          creditLimit: wallets.creditLimit,
        })
        .from(wallets)
        .where(eq(wallets.workspaceId, validWorkspaceId))
        .orderBy(asc(wallets.createdAt), asc(wallets.id)),
      this.ledger.getWalletNetFlows(validWorkspaceId),
    ]);

    return rows.map((row) => ({
      ...row,
      balance: row.openingBalance + (flows.get(row.id) ?? 0n),
    }));
  }

  async create(workspaceId: string, input: CreateWalletInput): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const row = await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [inserted] = await tx
        .insert(wallets)
        .values({
          workspaceId: validWorkspaceId,
          type: input.type,
          name: input.name,
          openingBalance: input.openingBalance,
          creditLimit:
            input.type === 'credit' ? (input.creditLimit ?? null) : null,
        })
        .returning({
          id: wallets.id,
          type: wallets.type,
          name: wallets.name,
          openingBalance: wallets.openingBalance,
          creditLimit: wallets.creditLimit,
        });
      return inserted!;
    });

    return {
      ...row,
      balance: row.openingBalance,
    };
  }

  async findIdsInWorkspace(
    workspaceId: string,
    walletIds: readonly string[],
    reader: Db | Tx = this.db,
  ): Promise<Set<string>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const uniqueIds = Array.from(new Set(walletIds));
    if (uniqueIds.length === 0) {
      return new Set();
    }
    const rows = await reader
      .select({ id: wallets.id })
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, validWorkspaceId),
          inArray(wallets.id, uniqueIds),
        ),
      );
    return new Set(rows.map((row) => row.id));
  }
}
