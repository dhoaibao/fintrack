import type {
  AdminSignInMethod,
  AdminUser,
  AdminUserListQuery,
} from '@fintrack/shared';
import { ADMIN_USERS_PAGE_SIZE, idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  max,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { accounts, sessions, users, type UserRole } from './auth.schema.js';

/** An account as the admin sees it, without what other modules know. */
export type UserAccount = Omit<
  AdminUser,
  'createdAt' | 'lastActiveAt' | 'workspaceCount'
> & { createdAt: Date; lastActiveAt: Date | null };

/** What the rules of the admin actions need to know of an account. */
export interface AccountState {
  id: string;
  role: UserRole;
  disabled: boolean;
  emailVerified: boolean;
}

const stateColumns = {
  id: users.id,
  role: users.role,
  disabled: users.banned,
  emailVerified: users.emailVerified,
};

const accountColumns = {
  ...stateColumns,
  name: users.name,
  email: users.email,
  createdAt: users.createdAt,
  disableReason: users.banReason,
};

/** The provider ids of Better Auth, by the sign-in method each one gives. */
const SIGN_IN_METHODS: Record<string, AdminSignInMethod> = {
  credential: 'password',
  google: 'google',
};

/** Takes `text` as it is written, with no character of it a wildcard. */
const containing = (text: string) =>
  `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;

/**
 * The accounts, for the admin routes and the first-admin command (ADR-086).
 * It reads across all users, and no business table. It loads no sign-in code,
 * so the command can use it with a database alone.
 */
@Injectable()
export class UserAccountsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Newest first, one page after the user that `cursor` names. */
  async listPage({ query, filter, cursor }: AdminUserListQuery): Promise<{
    accounts: UserAccount[];
    nextCursor: string | null;
  }> {
    const conditions: (SQL | undefined)[] = [
      query
        ? or(
            ilike(users.name, containing(query)),
            ilike(users.email, containing(query)),
          )
        : undefined,
      filter === 'admin' ? eq(users.role, 'admin') : undefined,
      filter === 'disabled' ? eq(users.banned, true) : undefined,
      filter === 'unverified' ? eq(users.emailVerified, false) : undefined,
      // Compared in the database, which keeps more of the time than a Date.
      cursor
        ? sql`(${users.createdAt}, ${users.id}) < (select created_at, id from users where id = ${cursor})`
        : undefined,
    ];
    const rows = await this.db
      .select(accountColumns)
      .from(users)
      .where(and(...conditions))
      .orderBy(desc(users.createdAt), desc(users.id))
      // One more than a page tells whether there is another.
      .limit(ADMIN_USERS_PAGE_SIZE + 1);
    const page = rows.slice(0, ADMIN_USERS_PAGE_SIZE);
    return {
      accounts: await this.withSignIns(page),
      nextCursor: rows.length > page.length ? page.at(-1)!.id : null,
    };
  }

  async find(userId: string): Promise<UserAccount | null> {
    const rows = await this.db
      .select(accountColumns)
      .from(users)
      .where(eq(users.id, idSchema.parse(userId)));
    const [account] = await this.withSignIns(rows);
    return account ?? null;
  }

  async findIdByEmail(email: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()));
    return row?.id ?? null;
  }

  /** Read from the database each time, never from a session. */
  async stateOf(
    userId: string,
    reader: Db | Tx = this.db,
  ): Promise<AccountState | null> {
    const [row] = await reader
      .select(stateColumns)
      .from(users)
      .where(eq(users.id, idSchema.parse(userId)));
    return row ?? null;
  }

  async countAdmins(tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.banned, false)));
    return row!.total;
  }

  async setRole(tx: Tx, userId: string, role: UserRole): Promise<void> {
    await tx.update(users).set({ role }).where(eq(users.id, userId));
  }

  /** The plugin refuses new sessions to the banned, but ends none itself. */
  async disable(tx: Tx, userId: string, reason: string | null): Promise<void> {
    await tx
      .update(users)
      .set({ banned: true, banReason: reason })
      .where(eq(users.id, userId));
    await this.deleteSessions(tx, userId);
  }

  /** Clears the reason, which the user would otherwise receive (ADR-087). */
  async enable(tx: Tx, userId: string): Promise<void> {
    await tx
      .update(users)
      .set({ banned: false, banReason: null })
      .where(eq(users.id, userId));
  }

  /** Signs the user out everywhere. Returns how many sessions there were. */
  async deleteSessions(tx: Tx, userId: string): Promise<number> {
    const deleted = await tx
      .delete(sessions)
      .where(eq(sessions.userId, userId))
      .returning({ id: sessions.id });
    return deleted.length;
  }

  private async withSignIns(
    rows: Omit<UserAccount, 'signInMethods' | 'lastActiveAt'>[],
  ): Promise<UserAccount[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [providers, activity] = await Promise.all([
      this.db
        .select({ userId: accounts.userId, providerId: accounts.providerId })
        .from(accounts)
        .where(inArray(accounts.userId, ids)),
      this.db
        .select({ userId: sessions.userId, at: max(sessions.updatedAt) })
        .from(sessions)
        .where(inArray(sessions.userId, ids))
        .groupBy(sessions.userId),
    ]);
    const lastActive = new Map(activity.map((row) => [row.userId, row.at]));
    return rows.map((row) => {
      const used = new Set(
        providers
          .filter((provider) => provider.userId === row.id)
          .map((provider) => SIGN_IN_METHODS[provider.providerId]),
      );
      return {
        ...row,
        // In one fixed order, whatever order the accounts were made in.
        signInMethods: Object.values(SIGN_IN_METHODS).filter((method) =>
          used.has(method),
        ),
        lastActiveAt: lastActive.get(row.id) ?? null,
      };
    });
  }
}
