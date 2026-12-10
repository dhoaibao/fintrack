import type {
  AdminUser,
  AdminUserList,
  AdminUserListQuery,
} from '@fintrack/shared';
import { idSchema } from '@fintrack/shared';
import {
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import {
  UserAccountsService,
  type UserAccount,
} from '../auth/user-accounts.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import {
  judgeAdminAction,
  type AdminAction,
  type AdminRuleCode,
} from './admin-rules.js';

const AUDIT_ACTIONS = {
  disable: 'user.disable',
  enable: 'user.enable',
  'sign-out-all': 'user.sign_out_all',
  'grant-admin': 'admin.grant',
  'revoke-admin': 'admin.revoke',
} as const;

const RULE_MESSAGES: Record<AdminRuleCode, string> = {
  SELF_ACTION: 'An admin cannot do this to their own account',
  TARGET_IS_ADMIN: 'Revoke the admin role first',
  NOT_VERIFIED: 'The email address is not verified',
  TARGET_DISABLED: 'The account is disabled',
  LAST_ADMIN: 'At least one admin must remain',
};

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger('Admin');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: UserAccountsService,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly audit: AuditService,
  ) {}

  async list(query: AdminUserListQuery): Promise<AdminUserList> {
    const page = await this.accounts.listPage(query);
    return {
      users: await this.toItems(page.accounts),
      nextCursor: page.nextCursor,
    };
  }

  async get(userId: string): Promise<AdminUser> {
    const account = await this.accounts.find(this.parseUserId(userId));
    if (!account) throw new NotFoundException();
    const [item] = await this.toItems([account]);
    return item!;
  }

  /**
   * Does one admin action, or refuses it. One lock holds all of them, so that
   * two admins who act at once cannot both pass a check that only one should:
   * both revoking each other would otherwise leave none. `actorId` is null for
   * the command line. Returns whether anything changed.
   */
  async act(
    action: AdminAction,
    actorId: string | null,
    userId: string,
    reason: string | null = null,
  ): Promise<boolean> {
    const targetId = this.parseUserId(userId);
    const changed = await this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('fintrack.admin'))`,
      );
      // The guard let the actor in before the lock was held.
      if (actorId !== null) {
        const actor = await this.accounts.stateOf(actorId, tx);
        if (actor?.role !== 'admin' || actor.disabled) {
          throw new ForbiddenException();
        }
      }
      const target = await this.accounts.stateOf(targetId, tx);
      if (!target) throw new NotFoundException();

      const verdict = judgeAdminAction(
        action,
        actorId,
        target,
        await this.accounts.countAdmins(tx),
      );
      if (verdict === 'noop') return false;
      if (verdict !== 'apply') {
        throw new AppError(
          verdict,
          HttpStatus.CONFLICT,
          RULE_MESSAGES[verdict],
        );
      }

      switch (action) {
        case 'disable':
          await this.accounts.disable(tx, targetId, reason);
          break;
        case 'enable':
          await this.accounts.enable(tx, targetId);
          break;
        case 'sign-out-all':
          // With no session there is nothing to record.
          if ((await this.accounts.deleteSessions(tx, targetId)) === 0) {
            return false;
          }
          break;
        case 'grant-admin':
          await this.accounts.setRole(tx, targetId, 'admin');
          break;
        case 'revoke-admin':
          await this.accounts.setRole(tx, targetId, 'user');
          break;
      }
      await this.audit.record(tx, {
        actorUserId: actorId,
        action: AUDIT_ACTIONS[action],
        targetUserId: targetId,
      });
      return true;
    });
    if (changed) {
      // Ids only: no name, address, or reason.
      this.logger.log(`${action} by ${actorId ?? 'command'} on ${targetId}`);
    }
    return changed;
  }

  private parseUserId(userId: string): string {
    const parsed = idSchema.safeParse(userId);
    if (!parsed.success) throw new NotFoundException();
    return parsed.data;
  }

  private async toItems(accounts: UserAccount[]): Promise<AdminUser[]> {
    const workspaces = await this.workspaceAccess.countMembershipsOf(
      accounts.map((account) => account.id),
    );
    return accounts.map((account) => ({
      ...account,
      createdAt: account.createdAt.toISOString(),
      lastActiveAt: account.lastActiveAt?.toISOString() ?? null,
      workspaceCount: workspaces.get(account.id) ?? 0,
    }));
  }
}
