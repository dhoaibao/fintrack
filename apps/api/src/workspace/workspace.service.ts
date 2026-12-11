import { randomUUID } from 'node:crypto';
import {
  idSchema,
  MAX_OWNED_WORKSPACES,
  type CreateWorkspaceInput,
  SYSTEM_NAMES,
} from '@fintrack/shared';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  workspaceMembers,
  workspaces,
  type WorkspaceRole,
} from './workspace.schema.js';
import { UserDirectoryService } from '../auth/user-directory.service.js';

export interface WorkspaceSummary {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  monthStartDay: number;
  role: WorkspaceRole;
  /** True only for the caller's own personal workspace. */
  personal: boolean;
}

function summaryColumns(userId: string) {
  return {
    id: workspaces.id,
    name: workspaces.name,
    currency: workspaces.currency,
    timezone: workspaces.timezone,
    monthStartDay: workspaces.monthStartDay,
    role: workspaceMembers.role,
    personal: sql<boolean>`coalesce(${workspaces.personalUserId} = ${userId}, false)`,
  };
}

@Injectable()
export class WorkspaceService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly walletService: WalletService,
    private readonly categoryService: CategoryService,
    private readonly users: UserDirectoryService,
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

    const language = await this.users.languageOf(validUserId);
    const candidateId = randomUUID();
    return runInWorkspace(this.db, candidateId, async (tx) => {
      const [inserted] = await tx
        .insert(workspaces)
        .values({
          id: candidateId,
          personalUserId: validUserId,
          name: SYSTEM_NAMES.personalWorkspace[language],
        })
        .onConflictDoNothing({ target: workspaces.personalUserId })
        .returning({ id: workspaces.id });

      if (inserted) {
        await tx.insert(workspaceMembers).values({
          workspaceId: inserted.id,
          userId: validUserId,
          role: 'owner',
        });
        await this.walletService.createDefaultWallet(tx, inserted.id, language);
        await this.categoryService.createDefaultCategories(
          tx,
          inserted.id,
          language,
        );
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

  /**
   * A workspace like the personal one, owned by the user, who may own at most
   * MAX_OWNED_WORKSPACES. The creates of one user take turns, so a race cannot
   * pass the limit (ADR-082).
   */
  async create(
    userId: string,
    input: CreateWorkspaceInput,
  ): Promise<WorkspaceSummary> {
    // Canonical, so that two spellings of one user take the same lock.
    const validUserId = idSchema.parse(userId).toLowerCase();
    // Counted with the others, even when the sign-up hook did not make it.
    await this.ensurePersonalWorkspace(validUserId);

    const language = await this.users.languageOf(validUserId);
    const workspaceId = randomUUID();
    await runInWorkspace(this.db, workspaceId, async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${'workspaces:' + validUserId})::bigint)`,
      );
      const [owned] = await tx
        .select({ value: count() })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.userId, validUserId),
            eq(workspaceMembers.role, 'owner'),
          ),
        );
      if ((owned?.value ?? 0) >= MAX_OWNED_WORKSPACES) {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          `A user owns at most ${MAX_OWNED_WORKSPACES} workspaces`,
        );
      }
      await tx.insert(workspaces).values({
        id: workspaceId,
        personalUserId: null,
        name: input.name,
      });
      await tx.insert(workspaceMembers).values({
        workspaceId,
        userId: validUserId,
        role: 'owner',
      });
      await this.walletService.createDefaultWallet(tx, workspaceId, language);
      await this.categoryService.createDefaultCategories(
        tx,
        workspaceId,
        language,
      );
    });

    const created = await this.getForMember(validUserId, workspaceId);
    if (!created) {
      throw new Error('Created workspace missing');
    }
    return created;
  }

  async listForUser(userId: string): Promise<WorkspaceSummary[]> {
    const validUserId = idSchema.parse(userId);
    return this.db
      .select(summaryColumns(validUserId))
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

  async getForMember(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceSummary | null> {
    const validUserId = idSchema.parse(userId);
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await this.db
      .select(summaryColumns(validUserId))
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
