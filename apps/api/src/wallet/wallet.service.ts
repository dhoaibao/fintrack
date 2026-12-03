import {
  idSchema,
  type CreateWalletInput,
  type UpdateWalletInput,
  type Wallet,
  type WalletType,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionLedgerService } from '../transaction/transaction-ledger.service.js';
import { wallets } from './wallet.schema.js';

const WALLET_COLUMNS = {
  id: wallets.id,
  type: wallets.type,
  name: wallets.name,
  openingBalance: wallets.openingBalance,
  creditLimit: wallets.creditLimit,
  color: wallets.color,
  last4: wallets.last4,
  includeInNetWorth: wallets.includeInNetWorth,
};

function invalid(path: string, message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: [path], message }],
  );
}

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
        .select(WALLET_COLUMNS)
        .from(wallets)
        .where(eq(wallets.workspaceId, validWorkspaceId))
        .orderBy(
          asc(wallets.sortOrder),
          asc(wallets.createdAt),
          asc(wallets.id),
        ),
      this.ledger.getWalletNetFlows(validWorkspaceId),
    ]);

    return rows.map((row) => ({
      ...row,
      balance: row.openingBalance + (flows.get(row.id) ?? 0n),
    }));
  }

  /**
   * Until `tx` ends, no other write places a wallet of the workspace. The id
   * must be canonical, so that two spellings of one take the same lock.
   */
  private async lockOrder(tx: Tx, workspaceId: string): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${'wallet:' + workspaceId})::bigint)`,
    );
  }

  /** A new wallet goes after every other of its workspace. */
  private async insert(tx: Tx, workspaceId: string, input: CreateWalletInput) {
    const id = idSchema.parse(workspaceId).toLowerCase();
    await this.lockOrder(tx, id);
    const [last] = await tx
      .select({ sortOrder: max(wallets.sortOrder) })
      .from(wallets)
      .where(eq(wallets.workspaceId, id));
    const [inserted] = await tx
      .insert(wallets)
      .values({
        workspaceId: id,
        type: input.type,
        name: input.name,
        openingBalance: input.openingBalance,
        creditLimit:
          input.type === 'credit' ? (input.creditLimit ?? null) : null,
        color: input.color ?? null,
        last4: input.last4 ?? null,
        includeInNetWorth: input.includeInNetWorth ?? true,
        sortOrder: (last?.sortOrder ?? 0) + 1,
      })
      .returning(WALLET_COLUMNS);
    return inserted!;
  }

  async create(workspaceId: string, input: CreateWalletInput): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const row = await runInWorkspace(this.db, validWorkspaceId, (tx) =>
      this.insert(tx, validWorkspaceId, input),
    );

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
    return (await this.insert(tx, workspaceId, input)).id;
  }

  /** Changes what `input` holds; the balances are not among it. */
  async update(
    workspaceId: string,
    walletId: string,
    input: UpdateWalletInput,
  ): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const id = idSchema.safeParse(walletId);
    if (!id.success) throw new NotFoundException();
    const ofWallet = and(
      eq(wallets.workspaceId, validWorkspaceId),
      eq(wallets.id, id.data),
    );

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [row] = await tx
        .select(WALLET_COLUMNS)
        .from(wallets)
        .where(ofWallet)
        .for('update');
      if (!row) throw new NotFoundException();
      if (input.type && row.type === 'credit') {
        throw invalid('type', 'A credit wallet keeps its type');
      }
      const type = input.type ?? row.type;
      if (type === 'cash' && input.last4) {
        throw invalid('last4', 'A cash wallet has no last digits');
      }
      const [saved] = await tx
        .update(wallets)
        .set({
          type,
          name: input.name ?? row.name,
          color: input.color === undefined ? row.color : input.color,
          last4:
            type === 'cash'
              ? null
              : input.last4 === undefined
                ? row.last4
                : input.last4,
          includeInNetWorth: input.includeInNetWorth ?? row.includeInNetWorth,
        })
        .where(ofWallet)
        .returning(WALLET_COLUMNS);
      return {
        ...saved!,
        balance: await this.balanceOf(validWorkspaceId, id.data, tx),
      };
    });
  }

  /** Puts the wallets in the order of `ids`, which names each of them once. */
  async reorder(workspaceId: string, ids: readonly string[]): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId).toLowerCase();
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockOrder(tx, validWorkspaceId);
      const rows = await tx
        .select({ id: wallets.id })
        .from(wallets)
        .where(eq(wallets.workspaceId, validWorkspaceId));
      const named = new Set(ids);
      if (
        named.size !== rows.length ||
        ids.length !== rows.length ||
        !rows.every((row) => named.has(row.id))
      ) {
        throw invalid('ids', 'Name every wallet of the workspace once');
      }
      for (const [index, id] of ids.entries()) {
        await tx
          .update(wallets)
          .set({ sortOrder: index + 1 })
          .where(
            and(eq(wallets.workspaceId, validWorkspaceId), eq(wallets.id, id)),
          );
      }
    });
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
