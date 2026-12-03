import {
  idSchema,
  type WalletArchiveInput,
  type WalletArchivePreview,
  type WalletArchiveRefusal,
  type WalletArchiveResult,
  type Wallet,
} from '@fintrack/shared';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { DebtService } from '../debt/debt.service.js';
import { GoalService } from '../goal/goal.service.js';
import { RecurringRuleService } from '../transaction/recurring-rule.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { WalletService } from './wallet.service.js';

const REFUSALS: Record<WalletArchiveRefusal | 'counts' | 'archived', string> = {
  balance: 'Only a wallet with a balance of zero can be archived',
  goal: 'A goal holds its money in this wallet',
  debt: 'Something is owed on a debt of this wallet',
  counts: 'What the archive would change is no longer what was shown',
  archived: 'The wallet is already archived',
};

function refused(path: keyof typeof REFUSALS): AppError {
  return new AppError('CONFLICT', HttpStatus.CONFLICT, REFUSALS[path], [
    { path: [path], message: REFUSALS[path] },
  ]);
}

/**
 * Archives and restores a wallet (ADR-066). It owns no table: the rules, the
 * goals, and the debts are read and changed by the services that own them, in
 * one transaction.
 */
@Injectable()
export class WalletArchiveService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly wallets: WalletService,
    private readonly rules: RecurringRuleService,
    private readonly goals: GoalService,
    private readonly debts: DebtService,
  ) {}

  /** What an archive of the wallet would do, or what refuses it. */
  async preview(
    workspaceId: string,
    walletId: string,
  ): Promise<WalletArchivePreview> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const wallet = await this.wallets.findOne(tx, validWorkspaceId, walletId);
      if (wallet.archivedAt !== null) throw refused('archived');
      return this.read(tx, validWorkspaceId, wallet);
    });
  }

  /**
   * Archives the wallet, pauses its running rules, and turns off the goal
   * contributions from it, all at once or not at all.
   */
  async archive(
    workspaceId: string,
    userId: string,
    walletId: string,
    shown: WalletArchiveInput,
  ): Promise<WalletArchiveResult> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      // The rules and goals first, then the wallet: the jobs lock in this order,
      // so that neither waits for the other.
      const id = idSchema.safeParse(walletId);
      if (id.success) {
        await this.rules.countRunningOn(tx, validWorkspaceId, id.data, true);
        await this.goals.countAutoFrom(tx, validWorkspaceId, id.data, true);
      }
      const wallet = await this.wallets.findOne(
        tx,
        validWorkspaceId,
        walletId,
        true,
      );
      if (wallet.archivedAt !== null) throw refused('archived');
      // Read again under the lock of the wallet, which no new use passes.
      const found = await this.read(tx, validWorkspaceId, wallet);
      if (found.refusal) throw refused(found.refusal);
      if (found.rules !== shown.rules || found.goals !== shown.goals) {
        throw refused('counts');
      }
      const rules = await this.rules.pauseRunningOn(
        tx,
        validWorkspaceId,
        wallet.id,
      );
      const goals = await this.goals.stopAutoFrom(
        tx,
        validWorkspaceId,
        wallet.id,
      );
      return {
        wallet: await this.wallets.setArchived(
          tx,
          validWorkspaceId,
          wallet.id,
          new Date(),
        ),
        rules,
        goals,
      };
    });
  }

  /** Brings the wallet back, and turns nothing on again. */
  async restore(
    workspaceId: string,
    userId: string,
    walletId: string,
  ): Promise<Wallet> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const wallet = await this.wallets.findOne(
        tx,
        validWorkspaceId,
        walletId,
        true,
      );
      if (wallet.archivedAt === null) return wallet;
      return this.wallets.setArchived(tx, validWorkspaceId, wallet.id, null);
    });
  }

  private async read(
    tx: Tx,
    workspaceId: string,
    wallet: Wallet,
  ): Promise<WalletArchivePreview> {
    const refusal =
      wallet.balance !== 0n
        ? 'balance'
        : (await this.goals.holdsGoal(tx, workspaceId, wallet.id))
          ? 'goal'
          : (await this.debts.owesOn(tx, workspaceId, wallet.id))
            ? 'debt'
            : null;
    return {
      refusal,
      rules: await this.rules.countRunningOn(tx, workspaceId, wallet.id),
      goals: await this.goals.countAutoFrom(tx, workspaceId, wallet.id),
    };
  }

  private async requireOwner(workspaceId: string, userId: string) {
    if (!(await this.workspaceAccess.isOwner(userId, workspaceId))) {
      throw new AppError(
        'FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Only the owner may archive or restore a wallet',
      );
    }
  }
}
