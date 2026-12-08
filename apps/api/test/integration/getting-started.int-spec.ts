import { gettingStartedSchema } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

type Agent = Awaited<ReturnType<typeof signUpAndSignIn>>['agent'];

// AC-1 of run 10: what the getting-started card reads from the server (ADR-083).
describe('GET overview/getting-started', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.8', 10);

  const read = async (agent: Agent, workspaceId: string) => {
    const response = await agent
      .get(`/api/workspaces/${workspaceId}/overview/getting-started`)
      .expect(200);
    return gettingStartedSchema.strict().parse(response.body).transaction;
  };

  const firstOf = async (agent: Agent, path: string, key: string) => {
    const response = await agent.get(path).expect(200);
    return response.body[key] as { id: string; kind?: string }[];
  };

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  it('follows the live transactions of the workspace only', async () => {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name: 'Bắt đầu',
      ip: uniqueIp(),
    });
    const [personal] = await firstOf(agent, '/api/workspaces', 'workspaces');
    const workspaceId = personal!.id;
    const base = `/api/workspaces/${workspaceId}`;

    expect(await read(agent, workspaceId)).toBe(false);

    const [cash] = await firstOf(agent, `${base}/wallets`, 'wallets');
    const bank = await agent
      .post(`${base}/wallets`)
      .send({ type: 'bank', name: 'Ngân hàng', openingBalance: '100000' })
      .expect(201);
    const transfer = await agent
      .post(`${base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '20000',
        walletId: bank.body.id as string,
        toWalletId: cash!.id,
        occurredAt: '2026-11-26T08:15:00+07:00',
      })
      .expect(201);
    expect(await read(agent, workspaceId)).toBe(true);

    await agent
      .delete(`${base}/transactions/${transfer.body.id as string}`)
      .expect(204);
    expect(await read(agent, workspaceId)).toBe(false);

    await agent
      .post(`${base}/transactions/${transfer.body.id as string}/undo`)
      .expect(200);
    expect(await read(agent, workspaceId)).toBe(true);

    const categories = await firstOf(agent, `${base}/categories`, 'categories');
    const food = categories.find((each) => each.kind === 'expense')!;
    await agent
      .post(`${base}/transactions`)
      .send({
        kind: 'expense',
        amount: '35000',
        walletId: cash!.id,
        categoryId: food.id,
        occurredAt: '2026-11-26T09:15:00+07:00',
      })
      .expect(201);
    expect(await read(agent, workspaceId)).toBe(true);

    const second = await agent
      .post('/api/workspaces')
      .send({ name: 'Gia đình' })
      .expect(201);
    expect(await read(agent, second.body.id as string)).toBe(false);
  });

  it('refuses a non-member with 403', async () => {
    const owner = await signUpAndSignIn({
      app,
      db,
      name: 'Chủ',
      ip: uniqueIp(),
    });
    const stranger = await signUpAndSignIn({
      app,
      db,
      name: 'Lạ',
      ip: uniqueIp(),
    });
    const [workspace] = await firstOf(
      owner.agent,
      '/api/workspaces',
      'workspaces',
    );

    await stranger.agent
      .get(`/api/workspaces/${workspace!.id}/overview/getting-started`)
      .expect(403);
  });
});
