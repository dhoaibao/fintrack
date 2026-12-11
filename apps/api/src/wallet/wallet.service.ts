import {
  idSchema,
  MAX_VND_AMOUNT,
  type CreateWalletInput,
  type UpdateWalletInput,
  type Wallet,
  type WalletType,
  SYSTEM_NAMES,
  type Language,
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
import { UserDirectoryService } from '../auth/user-directory.service.js';

const WALLET_COLUMNS = {
  id: wallets.id,
  type: wallets.type,
  name: wallets.name,
  openingBalance: wallets.openingBalance,
  creditLimit: wallets.creditLimit,
  color: wallets.color,
  last4: wallets.last4,
  includeInNetWorth: wallets.includeInNetWorth,
  archivedAt: wallets.archivedAt,
};

type WalletRow = Pick<typeof wallets.$inferSelect, keyof typeof WALLET_COLUMNS>;

function toWallet(row: WalletRow, balance: bigint): Wallet {
  return {
    ...row,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    balance,
  };
}

/** What a write may know of a wallet that it names. */
export interface NamedWallet {
  type: WalletType;
  archived: boolean;
}

/** What refuses a write that would put an archived wallet to a new use. */
export const WALLET_ARCHIVED = 'The wallet is archived';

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
    private readonly users: UserDirectoryService,
  ) {}

  async createDefaultWallet(tx: Tx, workspaceId: string, language: Language) {
    const [wallet] = await tx
      .insert(wallets)
      .values({
        workspaceId,
        type: 'cash',
        name: SYSTEM_NAMES.cashWallet[language],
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

    return rows.map((row) =>
      toWallet(row, row.openingBalance + (flows.get(row.id) ?? 0n)),
    );
  }

  /**
   * What each wallet held when `day` began on the workspace's clock. An opening
   * balance counts from the start, whenever its wallet was made.
   */
  async balancesBefore(
    workspaceId: string,
    day: string,
    timezone: string,
  ): Promise<Map<string, bigint>> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [rows, flows] = await Promise.all([
      this.db
        .select({ id: wallets.id, openingBalance: wallets.openingBalance })
        .from(wallets)
        .where(eq(wallets.workspaceId, validWorkspaceId)),
      this.ledger.getWalletNetFlows(validWorkspaceId, { day, timezone }),
    ]);
    return new Map(
      rows.map((row) => [
        row.id,
        row.openingBalance + (flows.get(row.id) ?? 0n),
      ]),
    );
  }

  /** The wallets of type savings, archived ones too: their money stays saved. */
  async savingsWalletIds(
    workspaceId: string,
    reader: Db | Tx = this.db,
  ): Promise<string[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await reader
      .select({ id: wallets.id })
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, validWorkspaceId),
          eq(wallets.type, 'savings'),
        ),
      );
    return rows.map((row) => row.id);
  }

  /** The wallets that pickers and quick add may offer, in their order. */
  async listActive(workspaceId: string): Promise<Wallet[]> {
    const all = await this.listWithBalances(workspaceId);
    return all.filter((wallet) => wallet.archivedAt === null);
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

    return toWallet(row, row.openingBalance);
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
    userId: string,
  ): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const id = idSchema.safeParse(walletId);
    if (!id.success) throw new NotFoundException();
    const ofWallet = and(
      eq(wallets.workspaceId, validWorkspaceId),
      eq(wallets.id, id.data),
    );
    // For the title of an adjustment, read before the transaction takes a
    // connection of its own.
    const language = await this.users.languageOf(userId);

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
      if (input.balance !== undefined) {
        await this.adjust(
          tx,
          validWorkspaceId,
          id.data,
          row,
          input.balance,
          language,
        );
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
      return toWallet(
        saved!,
        await this.balanceOf(validWorkspaceId, id.data, tx),
      );
    });
  }

  /**
   * One wallet of the workspace with its balance. With `lock`, it is held FOR
   * UPDATE until `tx` ends, so that no write puts it to a use while it is
   * archived or restored.
   */
  async findOne(
    tx: Tx,
    workspaceId: string,
    walletId: string,
    lock = false,
  ): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const id = idSchema.safeParse(walletId);
    if (!id.success) throw new NotFoundException();
    const query = tx
      .select(WALLET_COLUMNS)
      .from(wallets)
      .where(
        and(eq(wallets.workspaceId, validWorkspaceId), eq(wallets.id, id.data)),
      );
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw new NotFoundException();
    return toWallet(row, await this.balanceOf(validWorkspaceId, id.data, tx));
  }

  /** Sets or clears the date of the archive of a wallet that `tx` holds. */
  async setArchived(
    tx: Tx,
    workspaceId: string,
    walletId: string,
    archivedAt: Date | null,
  ): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const id = idSchema.parse(walletId);
    const [row] = await tx
      .update(wallets)
      .set({ archivedAt })
      .where(and(eq(wallets.workspaceId, validWorkspaceId), eq(wallets.id, id)))
      .returning(WALLET_COLUMNS);
    return toWallet(row!, await this.balanceOf(validWorkspaceId, id, tx));
  }

  /**
   * Records the difference between the balance of a wallet and the `wanted`
   * one, in `tx`, which holds the wallet FOR UPDATE: another adjustment, and a
   * write that names the wallet, wait for it. A delete, an undo, or a move of a
   * transaction off the wallet does not, and counts as made after the record.
   * No difference records nothing.
   */
  private async adjust(
    tx: Tx,
    workspaceId: string,
    walletId: string,
    row: WalletRow,
    wanted: bigint,
    language: Language,
  ): Promise<void> {
    // What is owed on a card is edited on its debt.
    if (row.type === 'credit') {
      throw invalid('balance', 'A credit wallet takes no adjustment');
    }
    if (row.archivedAt !== null) throw invalid('balance', WALLET_ARCHIVED);
    const difference =
      wanted - (await this.balanceOf(workspaceId, walletId, tx));
    if (difference === 0n) return;
    if (difference > MAX_VND_AMOUNT || difference < -MAX_VND_AMOUNT) {
      throw invalid('balance', 'The difference is more than one entry holds');
    }
    await this.ledger.recordAdjustment(
      tx,
      workspaceId,
      walletId,
      difference,
      language,
    );
  }

  /** Puts the wallets in the order of `ids`, which names each of them once. */
  async reorder(workspaceId: string, ids: readonly string[]): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId).toLowerCase();
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await this.lockOrder(tx, validWorkspaceId);
      // A write that only names a wallet holds it FOR KEY SHARE, which this lock
      // does not wait for, so a reorder cannot deadlock with one (ADR-067).
      const rows = await tx
        .select({ id: wallets.id })
        .from(wallets)
        .where(eq(wallets.workspaceId, validWorkspaceId))
        .orderBy(asc(wallets.id))
        .for('no key update');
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

  /**
   * The wallets of `walletIds` that the workspace has, for a write that names
   * them. Each is held FOR KEY SHARE until `tx` ends, so that no archive,
   * restore, or edit of the wallet, which lock it FOR UPDATE, passes between
   * this read and the write; the caller refuses an archived one that it would
   * put to a new use (ADR-066, ADR-067).
   */
  async findForWrite(
    workspaceId: string,
    walletIds: readonly string[],
    tx: Tx,
  ): Promise<Map<string, NamedWallet>> {
    const uniqueIds = Array.from(new Set(walletIds));
    if (uniqueIds.length === 0) return new Map();
    const rows = await tx
      .select({
        id: wallets.id,
        type: wallets.type,
        archivedAt: wallets.archivedAt,
      })
      .from(wallets)
      .where(
        and(
          eq(wallets.workspaceId, idSchema.parse(workspaceId)),
          inArray(wallets.id, uniqueIds),
        ),
      )
      .orderBy(asc(wallets.id))
      .for('key share');
    return new Map(
      rows.map((row) => [
        row.id,
        { type: row.type, archived: row.archivedAt !== null },
      ]),
    );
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
}
