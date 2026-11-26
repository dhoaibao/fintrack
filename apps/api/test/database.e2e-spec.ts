import type { INestApplication } from '@nestjs/common';
import pg, { type Pool } from 'pg';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { createApp } from '../src/bootstrap.js';
import { loadEnv } from '../src/config/env.js';
import { PG_POOL } from '../src/database/tokens.js';

describe('loadEnv', () => {
  it('accepts a postgres URL', () => {
    const url = 'postgresql://user:pass@localhost:5433/db';

    expect(loadEnv({ DATABASE_URL: url })).toEqual({ DATABASE_URL: url });
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow('DATABASE_URL is required');
  });

  it.each([
    'postgres://postgres:hunter2@localhost:5433',
    'postgres://postgres:hunter2@localhost:5433/',
    'postgres://postgres:hunter2@localhost:5433?sslmode=disable',
    'postgres://postgres:hunter2@[bad/db',
    // pg would keep this escape literally, and decode the next one to it.
    'postgres://postgres:hunter2@localhost:5433/acme%2Fbooks',
    'postgres://postgres:hunter2@localhost:5433/acme%252Fbooks',
    'postgres://postgres:hunter2@localhost:5433/s%E1%BB%95',
    'postgres://postgres:hunter2@localhost:5433/acme/books',
    // The path looks right here, but pg would use another name.
    'postgres://postgres:hunter2@localhost:5433/fintrack ',
    'postgres://postgres:hunter2@%2Fvar%2Frun%2Fpostgresql/fintrack?host=127.0.0.1',
    `postgres://postgres:hunter2@localhost:5433/${'a'.repeat(64)}`,
  ])('rejects a URL without a plain database name: %s', (url) => {
    const load = () => loadEnv({ DATABASE_URL: url });

    expect(load).toThrow(
      'DATABASE_URL must be a URL that ends with a database name',
    );
    expect(load).not.toThrow('hunter2');
  });

  it.each([
    ['postgres://u:p@localhost:5433/fintrack', 'fintrack'],
    ['postgresql://u:p%40ss@db/Fin_Track-2?sslmode=disable', 'Fin_Track-2'],
    ['postgres://u:p@localhost/fintrack?database=other', 'fintrack'],
    [`postgres://u:p@localhost/${'a'.repeat(63)}`, 'a'.repeat(63)],
  ])('accepts %s, which pg reads as that name', (url, name) => {
    const { DATABASE_URL } = loadEnv({ DATABASE_URL: url });

    // A client that never connects shows the database pg would use.
    expect(new pg.Client({ connectionString: DATABASE_URL }).database).toBe(
      name,
    );
  });

  it('rejects another URL without quoting it', () => {
    const load = () => loadEnv({ DATABASE_URL: 'mysql://user:hunter2@db' });

    expect(load).toThrow('DATABASE_URL must start with postgres://');
    expect(load).not.toThrow('hunter2');
  });
});

describe('database module', () => {
  let app: INestApplication;

  it('opens no connection until a query and ends the pool on close', async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    const pool = app.get<Pool>(PG_POOL);

    await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(pool.totalCount).toBe(0);

    await app.close();
    expect(pool.ended).toBe(true);
  });
});
