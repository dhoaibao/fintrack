import { randomBytes } from 'node:crypto';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../../../src/database/run-migrations.js';

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

async function runOn(connectionString: string, statement: string) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Throws unless a connection through `url` lands in the database `name`. */
export async function requireDatabase(url: string, name: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const result = await client.query<{ name: string }>(
      'select current_database() as name',
    );
    if (result.rows[0]?.name !== name) {
      throw new Error('The test database URL does not lead to that database');
    }
  } finally {
    await client.end();
  }
}

/**
 * Creates an empty database for this run beside the one in DATABASE_URL,
 * migrates it, and hands its URL to the tests. The database in DATABASE_URL is
 * only used to connect: nothing in it is read or changed. The returned teardown
 * drops the new database.
 */
export default async function setup(project: TestProject) {
  const serverUrl = process.env.DATABASE_URL;
  if (!serverUrl) {
    throw new Error('Set DATABASE_URL to run the integration tests');
  }
  // Nothing here comes from the configured name: a name derived from it can be
  // cut off or decoded back into that name. This one is short plain ASCII.
  const name = `fintrack_it_${randomBytes(8).toString('hex')}`;
  const testUrl = new URL(serverUrl);
  testUrl.pathname = `/${name}`;
  const quoted = pg.escapeIdentifier(name);

  // This fails if the name is taken, so the drop below can only ever remove a
  // database that this run created.
  await runOn(serverUrl, `create database ${quoted}`);
  const teardown = () =>
    runOn(serverUrl, `drop database ${quoted} with (force)`);

  try {
    // Connection options can override the path, so check before any DDL.
    await requireDatabase(testUrl.href, name);
    await runMigrations(testUrl.href);
  } catch (error) {
    await teardown();
    throw error;
  }
  project.provide('testDatabaseUrl', testUrl.href);
  return teardown;
}
