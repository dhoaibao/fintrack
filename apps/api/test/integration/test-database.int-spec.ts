import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import setup, {
  requireDatabase,
  type TestProject,
} from './support/global-setup.js';
import { testDatabaseUrl } from './support/test-database-url.js';

describe('integration test database', () => {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });

  beforeAll(() => client.connect());
  afterAll(() => client.end());

  const urls: string[] = [];
  const project = {
    provide: (_key: string, url: string) => urls.push(url),
  } as unknown as TestProject;

  async function exists(url: string) {
    const name = decodeURIComponent(new URL(url).pathname.slice(1));
    const result = await client.query(
      'select 1 from pg_database where datname = $1',
      [name],
    );
    return result.rowCount === 1;
  }

  it('gives each run its own database and drops only that one', async () => {
    urls.length = 0;

    const dropFirst = await setup(project);
    const dropSecond = await setup(project);
    const [first = '', second = ''] = urls;

    try {
      expect(second).not.toBe(first);
      expect(await exists(first)).toBe(true);
      expect(await exists(second)).toBe(true);

      await dropSecond();

      expect(await exists(second)).toBe(false);
      expect(await exists(first)).toBe(true);
      expect(await exists(testDatabaseUrl())).toBe(true);
    } finally {
      await dropFirst();
    }
    expect(await exists(first)).toBe(false);
  });

  // 63 bytes, the longest name PostgreSQL keeps. A test name built from it
  // used to be cut off and decoded back into it.
  it('leaves a configured database with an awkward name untouched', async () => {
    const configuredName = `${'a'.repeat(44)}${randomBytes(8).toString('hex')}%23`;
    const configuredUrl = new URL(testDatabaseUrl());
    configuredUrl.pathname = `/${configuredName}`;
    const quoted = pg.escapeIdentifier(configuredName);
    const originalUrl = process.env.DATABASE_URL;

    await client.query(`create database ${quoted}`);
    try {
      await requireDatabase(configuredUrl.href, configuredName);
      process.env.DATABASE_URL = configuredUrl.href;
      urls.length = 0;

      const drop = await setup(project);
      try {
        expect(new URL(urls[0] ?? '').pathname).toMatch(
          /^\/fintrack_it_[0-9a-f]{16}$/,
        );
      } finally {
        await drop();
      }

      const configured = new pg.Client({
        connectionString: configuredUrl.href,
      });
      await configured.connect();
      try {
        const tables = await configured.query(
          `select 1 from information_schema.tables
           where table_schema in ('public', 'drizzle')`,
        );
        expect(tables.rowCount).toBe(0);
      } finally {
        await configured.end();
      }
    } finally {
      process.env.DATABASE_URL = originalUrl;
      await client.query(`drop database ${quoted} with (force)`);
    }
  });

  it('refuses a URL that leads to another database', async () => {
    await expect(
      requireDatabase(testDatabaseUrl(), 'another_database'),
    ).rejects.toThrow('does not lead to that database');
  });
});
