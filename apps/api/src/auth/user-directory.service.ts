import { DEFAULT_LANGUAGE, idSchema, type Language } from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { users } from './auth.schema.js';

/** Where an email goes, and the language to write it in. */
export interface Recipient {
  email: string;
  language: Language;
}

/**
 * Where a user can be reached, and in which language (ADR-090). It reads the
 * users alone and loads no sign-in code, so the worker can use it (ADR-038).
 */
@Injectable()
export class UserDirectoryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** The language of an account; Vietnamese for one that is not there. */
  async languageOf(userId: string): Promise<Language> {
    const [row] = await this.db
      .select({ language: users.language })
      .from(users)
      .where(eq(users.id, idSchema.parse(userId)));
    return row?.language ?? DEFAULT_LANGUAGE;
  }

  /**
   * Each of `userIds` who may be sent email: the address is verified and the
   * account is not disabled (ADR-087). A caller inside a transaction passes
   * it, or a second connection is taken.
   */
  async verifiedRecipientsOf(
    userIds: readonly string[],
    reader: Db | Tx = this.db,
  ): Promise<Map<string, Recipient>> {
    const ids = userIds.map((id) => idSchema.parse(id));
    if (ids.length === 0) return new Map();
    const rows = await reader
      .select({
        id: users.id,
        email: users.email,
        language: users.language,
        verified: users.emailVerified,
        banned: users.banned,
      })
      .from(users)
      .where(inArray(users.id, ids));
    return new Map(
      rows.flatMap((row) =>
        row.verified && !row.banned
          ? [[row.id, { email: row.email, language: row.language }]]
          : [],
      ),
    );
  }
}
