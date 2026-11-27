import { randomUUID } from 'node:crypto';
import { idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  workspaceMembers,
  workspaces,
  type WorkspaceRole,
} from './workspace.schema.js';

export interface WorkspaceSummary {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  monthStartDay: number;
  role: WorkspaceRole;
}

@Injectable()
export class WorkspaceService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly walletService: WalletService,
    private readonly categoryService: CategoryService,
  ) {}

  async ensurePersonalWorkspace(userId: string): Promise<string> {
    const validUserId = idSchema.parse(userId);
    const [existing] = await this.db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.personalUserId, validUserId))
      .limit(1);
    if (existing) {
      return existing.id;
    }

    const candidateId = randomUUID();
    return runInWorkspace(this.db, candidateId, async (tx) => {
      const [inserted] = await tx
        .insert(workspaces)
        .values({
          id: candidateId,
          personalUserId: validUserId,
          name: 'Cá nhân',
        })
        .onConflictDoNothing({ target: workspaces.personalUserId })
        .returning({ id: workspaces.id });

      if (inserted) {
        await tx.insert(workspaceMembers).values({
          workspaceId: inserted.id,
          userId: validUserId,
          role: 'owner',
        });
        await this.walletService.createDefaultWallet(tx, inserted.id);
        await this.categoryService.createDefaultCategories(tx, inserted.id);
        return inserted.id;
      }

      const [winner] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.personalUserId, validUserId))
        .limit(1);
      if (!winner) {
        throw new Error('Personal workspace missing after conflict');
      }
      return winner.id;
    });
  }

  async listForUser(userId: string): Promise<WorkspaceSummary[]> {
    const validUserId = idSchema.parse(userId);
    return this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        currency: workspaces.currency,
        timezone: workspaces.timezone,
        monthStartDay: workspaces.monthStartDay,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, validUserId))
      .orderBy(asc(workspaces.createdAt));
  }

  async listForUserWithEnsure(userId: string): Promise<WorkspaceSummary[]> {
    const rows = await this.listForUser(userId);
    if (rows.length > 0) return rows;
    await this.ensurePersonalWorkspace(userId);
    return this.listForUser(userId);
  }

  async isMember(userId: string, workspaceId: string): Promise<boolean> {
    const parsedUser = idSchema.safeParse(userId);
    const parsedWorkspace = idSchema.safeParse(workspaceId);
    if (!parsedUser.success || !parsedWorkspace.success) {
      return false;
    }
    const [row] = await this.db
      .select({ workspaceId: workspaceMembers.workspaceId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, parsedWorkspace.data),
          eq(workspaceMembers.userId, parsedUser.data),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async getForMember(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceSummary | null> {
    const validUserId = idSchema.parse(userId);
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        currency: workspaces.currency,
        timezone: workspaces.timezone,
        monthStartDay: workspaces.monthStartDay,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, validWorkspaceId),
          eq(workspaceMembers.userId, validUserId),
        ),
      )
      .limit(1);
    return row ?? null;
  }
}
