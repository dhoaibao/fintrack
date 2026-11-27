import { apiErrorSchema } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { createApp } from '../src/bootstrap.js';
import { PG_POOL } from '../src/database/tokens.js';

describe('Auth and Workspace HTTP boundary (no database)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves GET /api/health anonymously without opening a pool connection', async () => {
    const pool = app.get<Pool>(PG_POOL);
    const response = await request(app.getHttpServer()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(pool.totalCount).toBe(0);
  });

  it('serves GET /api/auth/ok anonymously', async () => {
    const response = await request(app.getHttpServer()).get('/api/auth/ok');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('rejects anonymous GET /api/workspaces with 401 UNAUTHORIZED', async () => {
    const response = await request(app.getHttpServer()).get('/api/workspaces');

    expect(response.status).toBe(401);
    const body = apiErrorSchema.strict().parse(response.body);
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('rejects anonymous GET /api/workspaces/:workspaceId with 401 UNAUTHORIZED', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/workspaces/00000000-0000-4000-8000-000000000001',
    );

    expect(response.status).toBe(401);
    const body = apiErrorSchema.strict().parse(response.body);
    expect(body.code).toBe('UNAUTHORIZED');
  });
});
