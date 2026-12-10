import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  actOnUser,
  ApiRequestError,
  fetchUser,
  fetchUsers,
  OTHER_ERROR_MESSAGE,
} from './api.js';

const ID = '0197a3c4-0000-7000-8000-000000000001';

const USER = {
  id: ID,
  name: 'Lan',
  email: 'lan@example.com',
  emailVerified: true,
  signInMethods: ['password'],
  createdAt: '2026-01-02T03:04:05.000Z',
  lastActiveAt: null,
  workspaceCount: 1,
  role: 'user',
  disabled: false,
  disableReason: null,
};

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function refusal(status: number, body: unknown) {
  answer(status, body);
  const error = await fetchUser(ID).catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
}

afterEach(() => vi.unstubAllGlobals());

describe('the admin API client', () => {
  it.each([
    [
      'SELF_ACTION',
      'Bạn không thể thực hiện thao tác này với chính tài khoản của mình.',
    ],
    [
      'TARGET_IS_ADMIN',
      'Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này.',
    ],
    [
      'NOT_VERIFIED',
      'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.',
    ],
    [
      'TARGET_DISABLED',
      'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.',
    ],
    ['LAST_ADMIN', 'Cần giữ lại ít nhất một quản trị viên.'],
  ])('words %s as the spec does', async (code, message) => {
    const error = await refusal(409, { code, message: 'for developers' });

    expect(error.message).toBe(message);
    expect(error.status).toBe(409);
  });

  it.each([
    [403, { code: 'FORBIDDEN', message: 'Forbidden' }],
    [500, { code: 'INTERNAL_ERROR', message: 'Oops' }],
    [502, 'not an API error'],
  ])('words any other error (%i) the same way', async (status, body) => {
    const error = await refusal(status, body);

    expect(error.message).toBe(OTHER_ERROR_MESSAGE);
    expect(error.status).toBe(status);
  });

  it('leaves an empty search and the filter "all" out of the list query', async () => {
    const fetchMock = answer(200, { users: [USER], nextCursor: null });

    await fetchUsers({ query: '   ', filter: 'all' });

    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/users');
  });

  it('sends the search, the filter, and the cursor', async () => {
    const fetchMock = answer(200, { users: [], nextCursor: null });

    await fetchUsers({ query: ' a&b ', filter: 'disabled', cursor: ID });

    expect(fetchMock.mock.calls[0]![0]).toBe(
      `/api/admin/users?query=a%26b&filter=disabled&cursor=${ID}`,
    );
  });

  it('sends the reason of a disable as the shared schema reads it', async () => {
    const fetchMock = answer(200, USER);

    await actOnUser(ID, 'disable', '  spam  ');
    await actOnUser(ID, 'disable', '   ');

    expect(fetchMock.mock.calls.map(([, init]) => init?.body)).toEqual([
      '{"reason":"spam"}',
      '{"reason":null}',
    ]);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/admin/users/${ID}/disable`);
    expect(fetchMock.mock.calls[0]![1]?.method).toBe('POST');
  });

  it('sends no body with the other actions', async () => {
    const fetchMock = answer(200, USER);

    await actOnUser(ID, 'sign-out-all');

    expect(fetchMock.mock.calls[0]![1]?.body).toBeUndefined();
  });
});
