import { idSchema } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { users } from './auth.schema.js';

/**
 * Where a user can be reached. It reads the users alone and loads no sign-in
 * code, so the worker can use it (ADR-038).
 */
@Injectable()
export class UserDirectoryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * The address of each of `userIds` who may be sent email: the address is
   * verified and the account is not disabled (ADR-087).
   */
  async verifiedEmailsOf(
    userIds: readonly string[],
  ): Promise<Map<string, string>> {
    const ids = userIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        verified: users.emailVerified,
        banned: users.banned,
      })
      .from(users)
      .where(inArray(users.id, ids));
    return new Map(
      rows.flatMap((row) =>
        row.verified && !row.banned ? [[row.id, row.email]] : [],
      ),
    );
  }
}
