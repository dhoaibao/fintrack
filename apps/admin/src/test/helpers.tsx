import type { AdminUser, ApiErrorCode } from '@fintrack/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

export const OWN_ID = '0197a3c4-0000-7000-8000-000000000001';
export const OTHER_ID = '0197a3c4-0000-7000-8000-000000000002';

export function account(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: OTHER_ID,
    name: 'Lan Nguyễn',
    email: 'lan@example.com',
    emailVerified: true,
    signInMethods: ['password'],
    createdAt: '2026-01-02T20:00:00.000Z',
    lastActiveAt: '2026-03-04T05:00:00.000Z',
    workspaceCount: 2,
    role: 'user',
    disabled: false,
    disableReason: null,
    ...overrides,
  };
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

export const refusal = (code: ApiErrorCode, status: number) =>
  json({ code, message: 'for developers' }, status);

export const page = (users: AdminUser[], nextCursor: string | null = null) =>
  json({ users, nextCursor });

export interface Call {
  method: string;
  url: URL;
  body: string | undefined;
}

/** Answers `fetch` with `respond`, and keeps what was asked. */
export function fakeApi(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const call = {
      method: init?.method ?? 'GET',
      url: new URL(input, 'http://admin.test'),
      body: init?.body as string | undefined,
    };
    calls.push(call);
    return respond(call);
  });
  return calls;
}

export function renderAt(path: string) {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}
