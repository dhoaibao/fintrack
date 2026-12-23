import { idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { workspaceMembers, workspaces } from './workspace.schema.js';

@Injectable()
export class WorkspaceAccessService {
  constructor(@Inject(DB) private readonly db: Db) {}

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

  /** Whether the user owns the workspace, which is who may change its budget. */
  async isOwner(userId: string, workspaceId: string): Promise<boolean> {
    const parsedUser = idSchema.safeParse(userId);
    const parsedWorkspace = idSchema.safeParse(workspaceId);
    if (!parsedUser.success || !parsedWorkspace.success) {
      return false;
    }
    const [row] = await this.db
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, parsedWorkspace.data),
          eq(workspaceMembers.userId, parsedUser.data),
        ),
      )
      .limit(1);
    return row?.role === 'owner';
  }

  /** The users who belong to the workspace, in a stable order. */
  async listMemberIds(workspaceId: string): Promise<string[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await this.db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, validWorkspaceId))
      .orderBy(asc(workspaceMembers.userId));
    return rows.map((row) => row.userId);
  }

  /**
   * How many workspaces each of `userIds` belongs to, for the admin user list
   * (ADR-089). A count alone: it names no workspace.
   */
  async countMembershipsOf(
    userIds: readonly string[],
  ): Promise<Map<string, number>> {
    const ids = userIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({ userId: workspaceMembers.userId, total: count() })
      .from(workspaceMembers)
      .where(inArray(workspaceMembers.userId, ids))
      .groupBy(workspaceMembers.userId);
    return new Map(rows.map((row) => [row.userId, row.total]));
  }

  /**
   * The timezone and the first day of the month that a budget period counts
   * from: the day confirmed in the budget, or this one before any is.
   */
  async getCalendar(
    workspaceId: string,
  ): Promise<{ timezone: string; monthStartDay: number }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await this.db
      .select({
        timezone: workspaces.timezone,
        monthStartDay: workspaces.monthStartDay,
      })
      .from(workspaces)
      .where(eq(workspaces.id, validWorkspaceId))
      .limit(1);
    if (!row) {
      throw new Error(`Workspace not found: ${validWorkspaceId}`);
    }
    return row;
  }

  /** The day the workspace was created, in its own timezone. */
  async getCreatedDay(workspaceId: string): Promise<string> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await this.db
      .select({
        day: sql<string>`to_char(${workspaces.createdAt} at time zone ${workspaces.timezone}, 'YYYY-MM-DD')`,
      })
      .from(workspaces)
      .where(eq(workspaces.id, validWorkspaceId))
      .limit(1);
    if (!row) {
      throw new Error(`Workspace not found: ${validWorkspaceId}`);
    }
    return row.day;
  }

  /** A caller inside a transaction passes it, or a second connection is taken. */
  async getTimezone(
    workspaceId: string,
    reader: Db | Tx = this.db,
  ): Promise<string> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [row] = await reader
      .select({ timezone: workspaces.timezone })
      .from(workspaces)
      .where(eq(workspaces.id, validWorkspaceId))
      .limit(1);
    if (!row) {
      throw new Error(`Workspace not found: ${validWorkspaceId}`);
    }
    return row.timezone;
  }
}
