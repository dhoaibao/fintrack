import { randomUUID } from 'node:crypto';
import { MAX_VND_AMOUNT } from '@fintrack/shared';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../../src/auth/auth.schema.js';
import { categories } from '../../src/category/category.schema.js';
import type { Db } from '../../src/database/types.js';
import { recurringRules } from '../../src/transaction/recurring-rule.schema.js';
import {
  transactionSplits,
  transactions,
} from '../../src/transaction/transaction.schema.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';
import { testDatabaseUrl } from './support/test-database-url.js';

const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';

type Wallet = typeof wallets.$inferInsert;
type Category = typeof categories.$inferInsert;
type TransactionInsert = typeof transactions.$inferInsert;
type SplitInsert = typeof transactionSplits.$inferInsert;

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
    pool = new pg.Pool({ connectionString: testDatabaseUrl() });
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
    [
      'an opening balance above the largest amount',
      { openingBalance: MAX_VND_AMOUNT + 1n },
      'wallets_opening_balance_max_check',
    ],
    [
      'a credit limit above the largest amount',
      { type: 'credit', creditLimit: MAX_VND_AMOUNT + 1n },
      'wallets_credit_limit_max_check',
    ],
    [
      'a color outside the swatches',
      { color: 'red' as Wallet['color'] },
      'wallets_color_check',
    ],
    [
      'last digits that are not four',
      { type: 'bank', last4: '931' },
      'wallets_last4_check',
    ],
    [
      'last digits on a cash wallet',
      { last4: '0931' },
      'wallets_cash_last4_check',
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

  it('enforces transaction and split checks and composite workspace foreign keys', async () => {
    const [w1] = await db.insert(wallets).values(wallet()).returning();
    const [w2] = await db
      .insert(wallets)
      .values(wallet({ name: 'MoMo', type: 'ewallet' }))
      .returning();
    const [c1] = await db.insert(categories).values(category()).returning();
    const [otherWallet] = await db
      .insert(wallets)
      .values(wallet({ workspaceId: otherWorkspaceId }))
      .returning();
    const [otherCategory] = await db
      .insert(categories)
      .values(category({ workspaceId: otherWorkspaceId }))
      .returning();

    const baseTx: TransactionInsert = {
      workspaceId,
      kind: 'expense',
      amount: 35_000n,
      walletId: w1!.id,
      toWalletId: null,
      categoryId: c1!.id,
      occurredAt: new Date('2026-11-26T08:00:00Z'),
    };

    await expectViolation(
      db.insert(transactions).values({ ...baseTx, amount: 0n }),
      CHECK_VIOLATION,
      'transactions_amount_check',
    );
    await expectViolation(
      db
        .insert(transactions)
        .values({ ...baseTx, kind: 'refund' as TransactionInsert['kind'] }),
      CHECK_VIOLATION,
      'transactions_kind_check',
    );
    await expectViolation(
      db.insert(transactions).values({ ...baseTx, categoryId: null }),
      CHECK_VIOLATION,
      'transactions_kind_shape_check',
    );
    await expectViolation(
      db.insert(transactions).values({
        ...baseTx,
        kind: 'transfer',
        categoryId: null,
        toWalletId: w1!.id,
      }),
      CHECK_VIOLATION,
      'transactions_kind_shape_check',
    );

    await expectViolation(
      db.insert(transactions).values({ ...baseTx, walletId: otherWallet!.id }),
      FOREIGN_KEY_VIOLATION,
      'transactions_wallet_fk',
    );
    await expectViolation(
      db.insert(transactions).values({
        ...baseTx,
        kind: 'transfer',
        categoryId: null,
        toWalletId: otherWallet!.id,
      }),
      FOREIGN_KEY_VIOLATION,
      'transactions_to_wallet_fk',
    );
    await expectViolation(
      db
        .insert(transactions)
        .values({ ...baseTx, categoryId: otherCategory!.id }),
      FOREIGN_KEY_VIOLATION,
      'transactions_category_fk',
    );

    // Valid transfer and valid split expense succeed.
    await db.insert(transactions).values({
      ...baseTx,
      kind: 'transfer',
      categoryId: null,
      toWalletId: w2!.id,
    });
    const [tx] = await db.insert(transactions).values(baseTx).returning();

    const baseSplit: SplitInsert = {
      transactionId: tx!.id,
      workspaceId,
      totalAmount: 140_000n,
      peopleCount: 4,
      myShare: 35_000n,
    };

    await expectViolation(
      db.insert(transactionSplits).values({ ...baseSplit, peopleCount: 1 }),
      CHECK_VIOLATION,
      'transaction_splits_people_count_check',
    );
    await expectViolation(
      db
        .insert(transactionSplits)
        .values({ ...baseSplit, totalAmount: 34_999n }),
      CHECK_VIOLATION,
      'transaction_splits_amounts_check',
    );
    await expectViolation(
      db
        .insert(transactionSplits)
        .values({ ...baseSplit, workspaceId: otherWorkspaceId }),
      FOREIGN_KEY_VIOLATION,
      'transaction_splits_transaction_fk',
    );

    await db.insert(transactionSplits).values(baseSplit);
  });

  it('keeps an unticked income in the workspace of its transaction', async () => {
    const [own] = await db.insert(wallets).values(wallet()).returning();
    const [salary] = await db
      .insert(categories)
      .values(category({ name: 'Lương', kind: 'income' }))
      .returning();
    const [income] = await db
      .insert(transactions)
      .values({
        workspaceId,
        kind: 'income',
        amount: 1_000n,
        walletId: own!.id,
        categoryId: salary!.id,
        occurredAt: new Date(),
      })
      .returning();
    const exclude = (workspace: string, transactionId: string) =>
      db.execute(sql`
        insert into budget_income_exclusions (workspace_id, transaction_id)
        values (${workspace}, ${transactionId})
      `);

    await expectViolation(
      exclude(otherWorkspaceId, income!.id),
      FOREIGN_KEY_VIOLATION,
      'budget_income_exclusions_transaction_fk',
    );
    await expectViolation(
      exclude(workspaceId, randomUUID()),
      FOREIGN_KEY_VIOLATION,
      'budget_income_exclusions_transaction_fk',
    );
    await exclude(workspaceId, income!.id);
    await expect(exclude(workspaceId, income!.id)).rejects.toMatchObject({
      cause: { code: UNIQUE_VIOLATION },
    });
  });

  it('keeps one recurring transaction for a rule and date, and checks a rule', async () => {
    const [source] = await db.insert(wallets).values(wallet()).returning();
    const [expense] = await db
      .insert(categories)
      .values(category())
      .returning();
    const [owner] = await db
      .insert(users)
      .values({
        id: randomUUID(),
        name: 'Chủ',
        email: `${randomUUID()}@example.com`,
      })
      .returning();

    const baseRule: typeof recurringRules.$inferInsert = {
      workspaceId,
      kind: 'expense',
      amount: 35_000n,
      walletId: source!.id,
      categoryId: expense!.id,
      rrule: 'FREQ=DAILY',
      startsOn: '2026-11-26',
      nextRunOn: '2026-11-26',
      createdBy: owner!.id,
    };
    const refusedRules: [
      Partial<typeof recurringRules.$inferInsert>,
      string,
    ][] = [
      [{ amount: 0n }, 'recurring_rules_amount_check'],
      [{ amount: MAX_VND_AMOUNT + 1n }, 'recurring_rules_amount_max_check'],
      [{ kind: 'transfer' as 'expense' }, 'recurring_rules_kind_check'],
      [{ nextRunOn: '2026-11-25' }, 'recurring_rules_next_run_check'],
      [{ pausedAt: new Date() }, 'recurring_rules_pause_check'],
      [{ pauseReason: 'owner' }, 'recurring_rules_pause_check'],
      [
        { pausedAt: new Date(), pauseReason: 'broken' as 'owner' },
        'recurring_rules_pause_reason_check',
      ],
    ];
    for (const [values, constraint] of refusedRules) {
      await expectViolation(
        db.insert(recurringRules).values({ ...baseRule, ...values }),
        CHECK_VIOLATION,
        constraint,
      );
    }
    await expectViolation(
      db
        .insert(recurringRules)
        .values({ ...baseRule, workspaceId: otherWorkspaceId }),
      FOREIGN_KEY_VIOLATION,
      'recurring_rules_wallet_fk',
    );
    const [rule] = await db.insert(recurringRules).values(baseRule).returning();

    const manual: TransactionInsert = {
      workspaceId,
      kind: 'expense',
      amount: 35_000n,
      walletId: source!.id,
      categoryId: expense!.id,
      occurredAt: new Date('2026-11-25T17:00:00Z'),
    };
    const created: TransactionInsert = {
      ...manual,
      source: 'recurring',
      recurringRuleId: rule!.id,
      recurringOn: '2026-11-26',
    };

    await expectViolation(
      db.insert(transactions).values({ ...manual, source: 'recurring' }),
      CHECK_VIOLATION,
      'transactions_source_recurring_check',
    );
    await expectViolation(
      db.insert(transactions).values({ ...created, source: 'manual' }),
      CHECK_VIOLATION,
      'transactions_source_recurring_check',
    );
    await expectViolation(
      db.insert(transactions).values({ ...created, recurringOn: null }),
      CHECK_VIOLATION,
      'transactions_recurring_date_check',
    );

    await db.insert(transactions).values({ ...created, deletedAt: new Date() });
    // The deleted row still holds its rule and date.
    await expectViolation(
      db.insert(transactions).values(created),
      UNIQUE_VIOLATION,
      'transactions_workspace_recurring_unique',
    );
    // Rows with no rule never collide with each other.
    await db.insert(transactions).values([manual, manual]);
  });

  it('caps transaction and split amounts at the largest amount', async () => {
    const [source] = await db.insert(wallets).values(wallet()).returning();
    const [expense] = await db
      .insert(categories)
      .values(category())
      .returning();
    const largestTx: TransactionInsert = {
      workspaceId,
      kind: 'expense',
      amount: MAX_VND_AMOUNT,
      walletId: source!.id,
      categoryId: expense!.id,
      occurredAt: new Date('2026-11-26T08:00:00Z'),
    };

    await expectViolation(
      db
        .insert(transactions)
        .values({ ...largestTx, amount: MAX_VND_AMOUNT + 1n }),
      CHECK_VIOLATION,
      'transactions_amount_max_check',
    );
    const [tx] = await db.insert(transactions).values(largestTx).returning();
    expect(tx).toMatchObject({ amount: MAX_VND_AMOUNT });

    const largestSplit: SplitInsert = {
      transactionId: tx!.id,
      workspaceId,
      totalAmount: MAX_VND_AMOUNT,
      peopleCount: 2,
      myShare: MAX_VND_AMOUNT,
    };

    await expectViolation(
      db.insert(transactionSplits).values({
        ...largestSplit,
        totalAmount: MAX_VND_AMOUNT + 1n,
        myShare: 35_000n,
      }),
      CHECK_VIOLATION,
      'transaction_splits_total_amount_max_check',
    );
    // A share above the cap with a total within it breaks share <= total.
    await expectViolation(
      db
        .insert(transactionSplits)
        .values({ ...largestSplit, myShare: MAX_VND_AMOUNT + 1n }),
      CHECK_VIOLATION,
      'transaction_splits_amounts_check',
    );
    const [split] = await db
      .insert(transactionSplits)
      .values(largestSplit)
      .returning();
    expect(split).toMatchObject({
      totalAmount: MAX_VND_AMOUNT,
      myShare: MAX_VND_AMOUNT,
    });
  });
});
