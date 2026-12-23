import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs } from '../../src/audit/audit.schema.js';
import { users } from '../../src/auth/auth.schema.js';
import { testDatabaseUrl } from './support/test-database-url.js';

const apiRoot = fileURLToPath(new URL('../../', import.meta.url));

describe('the first-admin command', () => {
  const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
  const db = drizzle(pool);

  beforeAll(async () => {
    await pool.query('select 1');
  });
  afterAll(() => pool.end());

  async function account(values: Partial<typeof users.$inferInsert> = {}) {
    const [row] = await db
      .insert(users)
      .values({
        name: 'Người vận hành',
        email: `operator-${randomUUID()}@example.test`,
        emailVerified: true,
        ...values,
      })
      .returning();
    return row!;
  }

  /** Runs the built file with a database alone, as the server does. */
  async function run(...args: string[]) {
    try {
      const done = await promisify(execFile)(
        process.execPath,
        ['dist/auth/grant-admin.js', ...args],
        {
          cwd: apiRoot,
          env: {
            PATH: process.env.PATH,
            DATABASE_URL: testDatabaseUrl(),
          },
          timeout: 20_000,
        },
      );
      return { code: 0, output: done.stdout + done.stderr };
    } catch (error) {
      const failed = error as {
        code: number;
        stdout: string;
        stderr: string;
      };
      return { code: failed.code, output: failed.stdout + failed.stderr };
    }
  }

  const roleOf = async (userId: string) =>
    (await db.select().from(users).where(eq(users.id, userId)))[0]!.role;

  const auditOf = (userId: string) =>
    db.select().from(auditLogs).where(eq(auditLogs.targetUserId, userId));

  it('grants once, with no actor, and prints no address', async () => {
    const user = await account();

    const first = await run(`  ${user.email.toUpperCase()} `);
    const again = await run(user.email);

    expect([first.code, again.code]).toEqual([0, 0]);
    expect(first.output).toContain(user.id);
    expect(again.output).toContain('is an admin already');
    expect(first.output + again.output).not.toContain(user.email);
    expect(await roleOf(user.id)).toBe('admin');
    expect(await auditOf(user.id)).toMatchObject([
      { actorUserId: null, action: 'admin.grant' },
    ]);
  });

  it.each([
    ['an unverified', { emailVerified: false }],
    ['a disabled', { banned: true }],
  ])('refuses %s account', async (_case, values) => {
    const user = await account(values);

    const result = await run(user.email);

    expect(result.code).toBe(1);
    expect(result.output).not.toContain(user.email);
    expect(await roleOf(user.id)).toBe('user');
    expect(await auditOf(user.id)).toEqual([]);
  });

  it('fails for an unknown address and without one', async () => {
    const unknown = await run(`nobody-${randomUUID()}@example.test`);
    const missing = await run();

    expect([unknown.code, missing.code]).toEqual([1, 1]);
    expect(unknown.output).toContain('No account has this email address.');
    expect(missing.output).toContain('Usage:');
  });
});
