import { randomUUID } from 'node:crypto';
import { MAX_VND_AMOUNT } from '@fintrack/shared';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { categories } from '../../src/category/category.schema.js';
import type { Db } from '../../src/database/types.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';

const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503';

type Wallet = typeof wallets.$inferInsert;
type Category = typeof categories.$inferInsert;

describe('table constraints', () => {
  let pool: pg.Pool;
  let db: Db;
  let workspaceId: string;
  let otherWorkspaceId: string;

  async function createWorkspace() {
    const id = randomUUID();
    await db.insert(workspaces).values({ id, name: 'Cá nhân' });
    return id;
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: inject('testDatabaseUrl') });
    db = drizzle(pool);
    workspaceId = await createWorkspace();
    otherWorkspaceId = await createWorkspace();
  });

  afterAll(() => pool.end());

  const wallet = (values: Partial<Wallet> = {}): Wallet => ({
    workspaceId,
    type: 'cash',
    name: 'Tiền mặt',
    openingBalance: 0n,
    ...values,
  });

  const category = (values: Partial<Category> = {}): Category => ({
    workspaceId,
    name: 'Ăn uống',
    kind: 'expense',
    icon: 'utensils',
    colorToken: 'amber',
    ...values,
  });

  async function expectViolation(
    query: PromiseLike<unknown>,
    code: string,
    constraint: string,
  ) {
    // Drizzle wraps the pg error, so the details are on its cause.
    await expect(Promise.resolve(query)).rejects.toMatchObject({
      cause: { code, constraint },
    });
  }

  it('fills in the workspace defaults', async () => {
    const [row] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));

    expect(row).toMatchObject({
      currency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
      monthStartDay: 1,
    });
  });

  it('returns the largest amount as an exact bigint', async () => {
    const [row] = await db
      .insert(wallets)
      .values(
        wallet({
          type: 'credit',
          openingBalance: MAX_VND_AMOUNT,
          creditLimit: MAX_VND_AMOUNT,
        }),
      )
      .returning();

    expect(row).toMatchObject({
      openingBalance: MAX_VND_AMOUNT,
      creditLimit: MAX_VND_AMOUNT,
    });
  });

  it.each<[string, Partial<Wallet>, string]>([
    [
      'a negative opening balance',
      { openingBalance: -1n },
      'wallets_opening_balance_check',
    ],
    [
      'a zero credit limit',
      { type: 'credit', creditLimit: 0n },
      'wallets_credit_limit_check',
    ],
    [
      'a negative credit limit',
      { type: 'credit', creditLimit: -1n },
      'wallets_credit_limit_check',
    ],
    [
      'a credit limit on a cash wallet',
      { type: 'cash', creditLimit: 1000n },
      'wallets_credit_limit_check',
    ],
    [
      'an unknown wallet type',
      { type: 'crypto' as Wallet['type'] },
      'wallets_type_check',
    ],
  ])('rejects %s', async (_case, values, constraint) => {
    await expectViolation(
      db.insert(wallets).values(wallet(values)),
      CHECK_VIOLATION,
      constraint,
    );
  });

  it.each<[string, Partial<Category>, string]>([
    [
      'an unknown category kind',
      { kind: 'transfer' as Category['kind'] },
      'categories_kind_check',
    ],
    [
      'an unknown color token',
      { colorToken: 'red' as Category['colorToken'] },
      'categories_color_token_check',
    ],
  ])('rejects %s', async (_case, values, constraint) => {
    await expectViolation(
      db.insert(categories).values(category(values)),
      CHECK_VIOLATION,
      constraint,
    );
  });

  it('allows a parent from the same workspace only', async () => {
    const parentId = randomUUID();
    await db.insert(categories).values(category({ id: parentId }));

    await db.insert(categories).values(category({ parentId }));
    await expectViolation(
      db
        .insert(categories)
        .values(category({ workspaceId: otherWorkspaceId, parentId })),
      FOREIGN_KEY_VIOLATION,
      'categories_parent_fk',
    );
  });

  it('rejects a month start day that some months lack', async () => {
    await expectViolation(
      db.insert(workspaces).values({ name: 'Cá nhân', monthStartDay: 29 }),
      CHECK_VIOLATION,
      'workspaces_month_start_day_check',
    );
  });

  it('rejects a wallet without an existing workspace', async () => {
    await expectViolation(
      db.insert(wallets).values(wallet({ workspaceId: randomUUID() })),
      FOREIGN_KEY_VIOLATION,
      'wallets_workspace_id_workspaces_id_fk',
    );
  });
});
