import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/database/run-migrations.js';
import { testDatabaseUrl } from './support/test-database-url.js';

const apiRoot = fileURLToPath(new URL('../../', import.meta.url));

describe('migrations', () => {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });

  beforeAll(() => client.connect());
  afterAll(() => client.end());

  /** Everything a migration can change in the tables of this app. */
  async function describeSchema() {
    const columns = await client.query(
      `select table_name, column_name, udt_name, is_nullable, column_default
       from information_schema.columns where table_schema = 'public'
       order by table_name, column_name`,
    );
    const constraints = await client.query(
      `select conname, pg_get_constraintdef(oid) as definition
       from pg_constraint where connamespace = 'public'::regnamespace
       order by conname, definition`,
    );
    const applied = await client.query(
      'select hash, created_at from drizzle.__drizzle_migrations order by id',
    );
    return {
      columns: columns.rows as Record<string, string>[],
      constraints: constraints.rows,
      applied: applied.rows,
    };
  }

  it('keeps the title of a merchant rule in a nullable text column', async () => {
    const { columns } = await describeSchema();

    expect(
      columns.find(
        (column) =>
          column.table_name === 'merchant_rules' &&
          column.column_name === 'title',
      ),
    ).toMatchObject({
      udt_name: 'text',
      is_nullable: 'YES',
      column_default: null,
    });
  });

  it('creates the tables on an empty database', async () => {
    const { columns } = await describeSchema();

    expect([...new Set(columns.map((column) => column.table_name))]).toEqual([
      'accounts',
      'ai_parses',
      'ai_providers',
      'audit_logs',
      'budget_buckets',
      'budget_category_mappings',
      'budget_income_exclusions',
      'budget_period_snapshots',
      'budget_plans',
      'budget_start_days',
      'categories',
      'correction_examples',
      'debt_payments',
      'debt_schedule_entries',
      'debt_settings',
      'debts',
      'goal_contributions',
      'goals',
      'merchant_rules',
      'notification_settings',
      'notifications',
      'rate_limits',
      'recurring_rules',
      'sessions',
      'transaction_splits',
      'transactions',
      'users',
      'verifications',
      'wallets',
      'workspace_members',
      'workspaces',
    ]);

    const txTitle = columns.find(
      (column) =>
        column.table_name === 'transactions' && column.column_name === 'title',
    );
    expect(txTitle).toMatchObject({
      table_name: 'transactions',
      column_name: 'title',
      udt_name: 'text',
      is_nullable: 'YES',
    });
  });

  it('lets a closed period have no closer, who must otherwise be a user', async () => {
    const { columns, constraints } = await describeSchema();

    expect(
      columns.find(
        (column) =>
          column.table_name === 'budget_period_snapshots' &&
          column.column_name === 'closed_by',
      ),
    ).toMatchObject({ udt_name: 'uuid', is_nullable: 'YES' });
    expect(
      (constraints as { definition: string }[]).map((item) => item.definition),
    ).toContain('FOREIGN KEY (closed_by) REFERENCES users(id)');
  });

  it('keeps the payment schedule of a debt in its workspace (ADR-074)', async () => {
    const { columns, constraints } = await describeSchema();
    const column = (table: string, name: string) =>
      columns.find(
        (each) => each.table_name === table && each.column_name === name,
      );
    const definitions = (constraints as { definition: string }[]).map(
      (item) => item.definition,
    );

    expect(
      columns
        .filter((each) => each.table_name === 'debt_schedule_entries')
        .map((each) => [each.column_name, each.udt_name, each.is_nullable]),
    ).toEqual([
      ['amount', 'int8', 'NO'],
      ['created_at', 'timestamptz', 'NO'],
      ['debt_id', 'uuid', 'NO'],
      ['due_on', 'date', 'NO'],
      ['id', 'uuid', 'NO'],
      ['updated_at', 'timestamptz', 'NO'],
      ['workspace_id', 'uuid', 'NO'],
    ]);
    // A debt that has no schedule starts at zero payments counted.
    expect(column('debts', 'schedule_paid_base')).toMatchObject({
      udt_name: 'int8',
      is_nullable: 'NO',
      column_default: '0',
    });
    expect(definitions).toEqual(
      expect.arrayContaining([
        'FOREIGN KEY (workspace_id) REFERENCES workspaces(id)',
        'FOREIGN KEY (workspace_id, debt_id) REFERENCES debts(workspace_id, id)',
        'CHECK ((amount > 0))',
        'CHECK ((schedule_paid_base >= 0))',
      ]),
    );
    // The cap of one amount, as the other money columns have it.
    expect(
      definitions.some((item) =>
        /^CHECK \(\(amount <= .*999999999999999.*\)\)$/.test(item),
      ),
    ).toBe(true);
    const index = await client.query(
      `select indexdef from pg_indexes
       where indexname = 'debt_schedule_entries_date_unique'`,
    );
    expect(index.rows[0]?.indexdef).toContain(
      'UNIQUE INDEX debt_schedule_entries_date_unique ON public.debt_schedule_entries USING btree (workspace_id, debt_id, due_on)',
    );
  });

  it('stores money as int8', async () => {
    const { columns } = await describeSchema();
    const money = columns.filter((column) =>
      [
        'amount',
        'auto_amount',
        'credit_limit',
        'extra_amount',
        'income',
        'limit_amount',
        'min_payment',
        'my_share',
        'opening_balance',
        'owed_base',
        'principal',
        'schedule_paid_base',
        'target',
        'total_amount',
      ].includes(column.column_name ?? ''),
    );

    expect(
      money.map((column) => `${column.table_name}.${column.column_name}`),
    ).toEqual([
      'budget_buckets.limit_amount',
      'budget_period_snapshots.income',
      'budget_plans.income',
      'debt_schedule_entries.amount',
      'debt_settings.extra_amount',
      'debts.min_payment',
      'debts.owed_base',
      'debts.principal',
      'debts.schedule_paid_base',
      'goals.auto_amount',
      'goals.target',
      'recurring_rules.amount',
      'transaction_splits.my_share',
      'transaction_splits.total_amount',
      'transactions.amount',
      'wallets.credit_limit',
      'wallets.opening_balance',
    ]);
    // A budget amount is whole đồng, never a float or a numeric.
    expect(new Set(money.map((column) => column.udt_name))).toEqual(
      new Set(['int8']),
    );
  });

  it('gives earlier wallets the new fields and rewrites none of them', async () => {
    const name = `wallet_fields_${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);
    await client.query(`create database ${quoted}`);
    const target = new pg.Client({ connectionString: url.href });
    try {
      await target.connect();
      const files = (await readdir(join(apiRoot, 'drizzle')))
        .filter((file) => file.endsWith('.sql'))
        .sort();
      const apply = async (file: string) => {
        const text = await readFile(join(apiRoot, 'drizzle', file), 'utf8');
        for (const statement of text.split('--> statement-breakpoint')) {
          await target.query(statement);
        }
      };
      const added = files.indexOf('0018_wallet_fields.sql');
      for (const file of files.slice(0, added)) await apply(file);
      const workspace = await target.query<{ id: string }>(
        `insert into workspaces (name) values ('Cá nhân') returning id`,
      );
      await target.query(
        `insert into wallets (workspace_id, type, name, opening_balance, credit_limit, created_at)
         select $1, type, name, 5, credit_limit, now() + age * interval '1 second'
         from (values ('cash', 'A, cũ', null::bigint, 1), ('bank', 'B', null, 2),
                      ('ewallet', 'C', null, 3), ('credit', 'D', 9, 4))
           as old(type, name, credit_limit, age)`,
        [workspace.rows[0]!.id],
      );
      const read = async (columns: string) =>
        (
          await target.query(
            `select ${columns} from wallets order by created_at`,
          )
        ).rows;
      const earlier =
        'id, type, name, opening_balance, credit_limit, created_at, updated_at';
      const before = await read(earlier);

      await apply(files[added]!);

      expect(await read(earlier)).toEqual(before);
      expect(
        await read('color, last4, include_in_net_worth, sort_order'),
      ).toEqual(
        Array.from({ length: 4 }, () => ({
          color: null,
          last4: null,
          include_in_net_worth: true,
          sort_order: 0,
        })),
      );
      await target.query(
        `update wallets set type = 'savings' where type = 'bank'`,
      );
      await target.query(
        `insert into wallets (workspace_id, type, name, opening_balance, color, last4, sort_order, created_at)
         values ($1, 'bank', 'E', 7, 'pink', '0931', 2, now() + interval '5 seconds')`,
        [workspace.rows[0]!.id],
      );
      const full = `${earlier}, color, last4, include_in_net_worth, sort_order`;
      const beforeArchive = await read(full);

      await apply(files[files.indexOf('0019_wallet_archive.sql')]!);

      expect(await read(full)).toEqual(beforeArchive);
      expect(await read('archived_at')).toEqual(
        Array.from({ length: 5 }, () => ({ archived_at: null })),
      );
    } finally {
      await target.end();
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('adds the admin columns to existing users and rewrites nothing', async () => {
    const name = `admin_columns_${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);
    await client.query(`create database ${quoted}`);
    const target = new pg.Client({ connectionString: url.href });
    try {
      await target.connect();
      const files = (await readdir(join(apiRoot, 'drizzle')))
        .filter((file) => file.endsWith('.sql'))
        .sort();
      const apply = async (file: string) => {
        const text = await readFile(join(apiRoot, 'drizzle', file), 'utf8');
        for (const statement of text.split('--> statement-breakpoint')) {
          await target.query(statement);
        }
      };
      const added = files.indexOf('0026_admin_columns.sql');
      for (const file of files.slice(0, added)) await apply(file);
      await target.query(
        `insert into users (name, email, email_verified)
         values ('Cũ', 'cu@example.test', true), ('Mới', 'moi@example.test', false)`,
      );
      const read = async (columns: string) =>
        (await target.query(`select ${columns} from users order by email`))
          .rows;
      const earlier =
        'id, name, email, email_verified, image, created_at, updated_at';
      const before = await read(earlier);

      await apply(files[added]!);

      expect(await read(earlier)).toEqual(before);
      expect(await read('role, banned, ban_reason, ban_expires')).toEqual(
        Array.from({ length: 2 }, () => ({
          role: 'user',
          banned: false,
          ban_reason: null,
          ban_expires: null,
        })),
      );
      await expect(
        target.query(`update users set role = 'owner'`),
      ).rejects.toMatchObject({ constraint: 'users_role_check' });
      await expect(
        target.query(`update users set ban_reason = repeat('a', 201)`),
      ).rejects.toMatchObject({ constraint: 'users_ban_reason_check' });
    } finally {
      await target.end();
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('gives existing users Vietnamese and rewrites nothing else', async () => {
    const name = `user_language_${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);
    await client.query(`create database ${quoted}`);
    const target = new pg.Client({ connectionString: url.href });
    try {
      await target.connect();
      const files = (await readdir(join(apiRoot, 'drizzle')))
        .filter((file) => file.endsWith('.sql'))
        .sort();
      const apply = async (file: string) => {
        const text = await readFile(join(apiRoot, 'drizzle', file), 'utf8');
        for (const statement of text.split('--> statement-breakpoint')) {
          await target.query(statement);
        }
      };
      const added = files.indexOf('0028_user_language.sql');
      for (const file of files.slice(0, added)) await apply(file);
      await target.query(
        `insert into users (name, email, email_verified)
         values ('Cũ', 'cu@example.test', true), ('Mới', 'moi@example.test', false)`,
      );
      const read = async (columns: string) =>
        (await target.query(`select ${columns} from users order by email`))
          .rows;
      const earlier =
        'id, name, email, email_verified, image, role, banned, ban_reason, ban_expires, created_at, updated_at';
      const before = await read(earlier);

      await apply(files[added]!);

      expect(await read(earlier)).toEqual(before);
      expect(await read('language')).toEqual([
        { language: 'vi' },
        { language: 'vi' },
      ]);
      await expect(
        target.query(`update users set language = 'fr'`),
      ).rejects.toMatchObject({ constraint: 'users_language_check' });
      await target.query(`update users set language = 'en'`);
    } finally {
      await target.end();
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('keys the default categories made with their workspace, and no other', async () => {
    const name = `default_keys_${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);
    await client.query(`create database ${quoted}`);
    const target = new pg.Client({ connectionString: url.href });
    try {
      await target.connect();
      const files = (await readdir(join(apiRoot, 'drizzle')))
        .filter((file) => file.endsWith('.sql'))
        .sort();
      const apply = async (file: string) => {
        const text = await readFile(join(apiRoot, 'drizzle', file), 'utf8');
        for (const statement of text.split('--> statement-breakpoint')) {
          await target.query(statement);
        }
      };
      const column = files.findIndex((file) => file.startsWith('0029_'));
      const backfill = files.indexOf('0030_default_category_keys.sql');
      expect(column).toBeGreaterThan(0);
      expect(backfill).toBe(column + 1);
      for (const file of files.slice(0, column)) await apply(file);

      // A workspace and its defaults are written in one transaction, so that
      // their created_at is the same, as when the API makes them.
      const made = async (
        workspace: string,
        rows: [string, string, string | null][],
      ) => {
        await target.query('begin');
        const { rows: made } = await target.query(
          `insert into workspaces (name) values ($1) returning id`,
          [workspace],
        );
        const workspaceId = made[0].id as string;
        const ids = new Map<string, string>();
        for (const [label, kind, parent] of rows) {
          const { rows: inserted } = await target.query(
            `insert into categories
               (workspace_id, parent_id, name, kind, icon, color_token)
             values ($1, $2, $3, $4, 'gift', 'blue') returning id`,
            [
              workspaceId,
              parent === null ? null : ids.get(parent),
              label,
              kind,
            ],
          );
          ids.set(label, inserted[0].id as string);
        }
        await target.query('commit');
        return workspaceId;
      };
      const vietnamese = await made('Việt', [
        ['Ăn uống', 'expense', null],
        ['Cà phê', 'expense', 'Ăn uống'],
        ['Khác', 'expense', null],
        ['Lương', 'income', null],
        ['Thu nhập khác', 'income', null],
      ]);
      const english = await made('English', [
        ['Food and drink', 'expense', null],
        ['Coffee', 'expense', 'Food and drink'],
        ['Other', 'expense', null],
        ['Salary', 'income', null],
      ]);
      // Made later by a user: look-alikes of a default, in another workspace
      // of each language, and of the wrong kind.
      for (const [workspaceId, label, kind] of [
        [vietnamese, 'Salary', 'income'],
        [vietnamese, 'Thưởng', 'expense'],
        [english, 'Bills', 'expense'],
      ] as const) {
        await target.query(
          `insert into categories (workspace_id, name, kind, icon, color_token)
           values ($1, $2, $3, 'gift', 'blue')`,
          [workspaceId, label, kind],
        );
      }
      const read = async () =>
        (
          await target.query(
            `select w.name as workspace, c.name, c.kind
             from categories c join workspaces w on w.id = c.workspace_id
             order by w.name, c.kind, c.name`,
          )
        ).rows;
      const before = await read();

      await apply(files[column]!);
      await apply(files[backfill]!);

      expect(await read()).toEqual(before);
      const { rows } = await target.query(
        `select w.name as workspace, c.name, c.default_key
         from categories c join workspaces w on w.id = c.workspace_id`,
      );
      expect(
        Object.fromEntries(
          rows.map((row) => [`${row.workspace}/${row.name}`, row.default_key]),
        ),
      ).toEqual({
        'English/Bills': null,
        'English/Coffee': 'coffee',
        'English/Food and drink': 'food',
        'English/Other': 'other',
        'English/Salary': 'salary',
        'Việt/Ăn uống': 'food',
        'Việt/Cà phê': 'coffee',
        'Việt/Khác': 'other',
        'Việt/Lương': 'salary',
        'Việt/Salary': null,
        'Việt/Thu nhập khác': 'otherIncome',
        'Việt/Thưởng': null,
      });

      await expect(
        target.query(`update categories set default_key = 'rent'`),
      ).rejects.toMatchObject({ constraint: 'categories_default_key_check' });
      await expect(
        target.query(
          `update categories set default_key = 'food'
           where name = 'Thưởng'`,
        ),
      ).rejects.toMatchObject({
        constraint: 'categories_workspace_default_key_unique',
      });
    } finally {
      await target.end();
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('widens the kinds for adjustments, and rewrites no transaction', async () => {
    const name = `adjustments_${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);
    await client.query(`create database ${quoted}`);
    const target = new pg.Client({ connectionString: url.href });
    try {
      await target.connect();
      const files = (await readdir(join(apiRoot, 'drizzle')))
        .filter((file) => file.endsWith('.sql'))
        .sort();
      const apply = async (file: string) => {
        const text = await readFile(join(apiRoot, 'drizzle', file), 'utf8');
        for (const statement of text.split('--> statement-breakpoint')) {
          await target.query(statement);
        }
      };
      const added = files.indexOf('0020_balance_adjustment.sql');
      for (const file of files.slice(0, added)) await apply(file);
      const one = async (text: string, values: unknown[] = []) =>
        (await target.query<{ id: string }>(`${text} returning id`, values))
          .rows[0]!.id;
      const workspace = await one(
        `insert into workspaces (name) values ('Cá nhân')`,
      );
      const wallet = () =>
        one(
          `insert into wallets (workspace_id, type, name, opening_balance) values ($1, 'bank', 'A', 0)`,
          [workspace],
        );
      const [from, to] = [await wallet(), await wallet()];
      const category = await one(
        `insert into categories (workspace_id, name, kind, icon, color_token) values ($1, 'Ăn', 'expense', 'utensils', 'blue')`,
        [workspace],
      );
      const add = (
        kind: string,
        categoryId: string | null,
        toWalletId: string | null,
      ) =>
        target.query(
          `insert into transactions (workspace_id, kind, amount, wallet_id, category_id, to_wallet_id, occurred_at, source)
           values ($1, $2, 5, $3, $4, $5, now(), 'manual')`,
          [workspace, kind, from, categoryId, toWalletId],
        );
      await add('expense', category, null);
      await add('transfer', null, to);
      await expect(add('adjustment_in', null, null)).rejects.toMatchObject({
        code: '23514',
      });
      const read = async () =>
        (await target.query('select * from transactions order by id')).rows;
      const before = await read();

      await apply(files[added]!);

      expect(await read()).toEqual(before);
      await add('adjustment_in', null, null);
      await add('adjustment_out', null, null);
      for (const [categoryId, toWalletId] of [
        [category, null],
        [null, to],
      ] as const) {
        await expect(
          add('adjustment_in', categoryId, toWalletId),
        ).rejects.toMatchObject({
          constraint: 'transactions_kind_shape_check',
        });
      }
    } finally {
      await target.end();
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  // PostgreSQL cuts a longer name off, which lands in another database.
  it('runs no DDL when the server picks another database', async () => {
    const name = `${'b'.repeat(47)}${randomBytes(8).toString('hex')}`;
    const url = new URL(testDatabaseUrl());
    url.pathname = `/${name}`;
    const quoted = pg.escapeIdentifier(name);

    await client.query(`create database ${quoted}`);
    try {
      const longerUrl = new URL(url);
      longerUrl.pathname = `/${name}-more`;

      await expect(runMigrations(longerUrl.href)).rejects.toThrow(
        'Connected to another database than the requested one',
      );

      const target = new pg.Client({ connectionString: url.href });
      await target.connect();
      try {
        const schemas = await target.query(
          `select 1 from information_schema.schemata
           where schema_name = 'drizzle'`,
        );
        const tables = await target.query(
          `select 1 from information_schema.tables
           where table_schema = 'public'`,
        );
        expect([schemas.rowCount, tables.rowCount]).toEqual([0, 0]);
      } finally {
        await target.end();
      }
    } finally {
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('changes nothing when the migrate command runs again', async () => {
    const before = await describeSchema();

    // The built entry point that `bun run db:migrate` runs.
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['dist/database/migrate.js'],
      { cwd: apiRoot, env: process.env },
    );

    expect(stdout).toContain('Migrations are up to date');
    expect(await describeSchema()).toEqual(before);
  });
});
