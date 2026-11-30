import {
  idSchema,
  type CreateWalletInput,
  type Wallet,
  type WalletType,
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

  /** Creates a wallet inside the caller's transaction, and returns its id. */
  async createIn(
    tx: Tx,
    workspaceId: string,
    input: CreateWalletInput,
  ): Promise<string> {
    const [inserted] = await tx
      .insert(wallets)
      .values({
        workspaceId: idSchema.parse(workspaceId),
        type: input.type,
        name: input.name,
        openingBalance: input.openingBalance,
        creditLimit:
          input.type === 'credit' ? (input.creditLimit ?? null) : null,
      })
      .returning({ id: wallets.id });
    return inserted!.id;
  }

  /** The type of each wallet of `walletIds` that the workspace has. */
  async findTypesInWorkspace(
    workspaceId: string,
    walletIds: readonly string[],
    reader: Db | Tx = this.db,
  ): Promise<Map<string, WalletType>> {
    const uniqueIds = Array.from(new Set(walletIds));
    if (uniqueIds.length === 0) return new Map();
    const rows = await reader
      .select({ id: wallets.id, type: wallets.type })
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, idSchema.parse(workspaceId)),
          inArray(wallets.id, uniqueIds),
        ),
      );
    return new Map(rows.map((row) => [row.id, row.type]));
  }

  /** The balance of one wallet of the workspace, as the wallet list counts it. */
  async balanceOf(
    workspaceId: string,
    walletId: string,
    reader: Db | Tx = this.db,
  ): Promise<bigint> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await reader
      .select({ openingBalance: wallets.openingBalance })
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, validWorkspaceId),
          eq(wallets.id, idSchema.parse(walletId)),
        ),
      );
    if (!row) throw new Error('The wallet is not in the workspace');
    return (
      row.openingBalance +
      (await this.ledger.getNetFlowOf(validWorkspaceId, walletId, reader))
    );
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
