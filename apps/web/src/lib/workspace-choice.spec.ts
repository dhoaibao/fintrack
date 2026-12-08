import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chooseWorkspace,
  getWorkspaceSwitchCount,
  pickWorkspace,
  readWorkspaceChoice,
  resetWorkspaceChoiceForTests,
  workspaceChoiceKey,
} from './workspace-choice.js';
import { useActiveWorkspace, useCreateWorkspaceMutation } from './workspace.js';

const session = vi.hoisted(() => ({ userId: 'user-1' }));

vi.mock('./auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: session.userId, name: 'Anh', email: 'a@x.test' } },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
  },
}));

const PERSONAL = '11111111-1111-4111-8111-111111111111';
const FAMILY = '11111111-1111-4111-8111-111111111112';
const SHARED = '11111111-1111-4111-8111-111111111113';

function summary(
  id: string,
  name: string,
  extra: { role?: string; personal?: boolean } = {},
) {
  return {
    id,
    name,
    currency: 'VND',
    timezone: 'Asia/Ho_Chi_Minh',
    monthStartDay: 1,
    role: 'owner',
    ...extra,
  } as {
    id: string;
    name: string;
    currency: string;
    timezone: string;
    monthStartDay: number;
    role: string;
    personal?: boolean;
  };
}

// The personal workspace is not first, so a pick by position would fail.
const LIST = [
  summary(SHARED, 'Chung', { role: 'member', personal: false }),
  summary(PERSONAL, 'Cá nhân', { personal: true }),
  summary(FAMILY, 'Gia đình', { personal: false }),
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
}

beforeEach(() => {
  session.userId = 'user-1';
  resetWorkspaceChoiceForTests();
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('pickWorkspace', () => {
  it('takes the listed choice', () => {
    expect(pickWorkspace(LIST, FAMILY)?.id).toBe(FAMILY);
  });

  it.each([null, 'not-an-id', '99999999-9999-4999-8999-999999999999'])(
    'falls back to the personal workspace for the choice %j',
    (choice) => {
      expect(pickWorkspace(LIST, choice)?.id).toBe(PERSONAL);
    },
  );

  it('takes the first without a personal marker, and nothing from nothing', () => {
    const old = LIST.map((each) => ({ ...each, personal: undefined }));
    expect(pickWorkspace(old, null)?.id).toBe(SHARED);
    expect(pickWorkspace([], FAMILY)).toBeNull();
  });
});

describe('the stored choice', () => {
  it('is kept for each user apart', () => {
    chooseWorkspace('user-1', FAMILY);
    expect(window.localStorage.getItem(workspaceChoiceKey('user-1'))).toBe(
      FAMILY,
    );
    expect(readWorkspaceChoice('user-1')).toBe(FAMILY);
    expect(readWorkspaceChoice('user-2')).toBeNull();
  });

  it('reads an empty value as no choice', () => {
    window.localStorage.setItem(workspaceChoiceKey('user-1'), '');
    expect(readWorkspaceChoice('user-1')).toBeNull();
  });

  it('survives storage that throws, for the life of the tab', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readWorkspaceChoice('user-1')).toBeNull();
    chooseWorkspace('user-1', FAMILY);
    expect(readWorkspaceChoice('user-1')).toBe(FAMILY);
  });
});

describe('useActiveWorkspace with a choice (AC-7)', () => {
  function stubList() {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/workspaces') {
        return jsonResponse({ workspaces: LIST });
      }
      throw new Error(`Unexpected ${String(input)}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('shows the personal workspace without a choice and counts no switch on the first load', async () => {
    stubList();
    const { result } = renderHook(() => useActiveWorkspace(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.workspaceId).toBe(PERSONAL));
    expect(getWorkspaceSwitchCount()).toBe(0);
    expect(result.current.workspaces).toHaveLength(3);
    expect(result.current.ownedCount).toBe(2);
  });

  it('shows the stored choice after a reload', async () => {
    stubList();
    window.localStorage.setItem(workspaceChoiceKey('user-1'), FAMILY);
    const { result } = renderHook(() => useActiveWorkspace(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.workspaceId).toBe(FAMILY));
    expect(getWorkspaceSwitchCount()).toBe(0);
  });

  it('does not take the choice of another user on the same device', async () => {
    stubList();
    window.localStorage.setItem(workspaceChoiceKey('user-1'), FAMILY);
    session.userId = 'user-2';
    const { result } = renderHook(() => useActiveWorkspace(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.workspaceId).toBe(PERSONAL));
  });

  it('switches, counts the switch, and ignores a switch to the current one', async () => {
    stubList();
    const { result } = renderHook(() => useActiveWorkspace(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.workspaceId).toBe(PERSONAL));

    act(() => result.current.switchTo(PERSONAL));
    expect(getWorkspaceSwitchCount()).toBe(0);

    act(() => result.current.switchTo(FAMILY));
    expect(result.current.workspaceId).toBe(FAMILY);
    expect(getWorkspaceSwitchCount()).toBe(1);
    expect(window.localStorage.getItem(workspaceChoiceKey('user-1'))).toBe(
      FAMILY,
    );
  });
});

describe('useCreateWorkspaceMutation', () => {
  it('posts the name and makes the new workspace current at once', async () => {
    const NEW = '11111111-1111-4111-8111-111111111114';
    const created = summary(NEW, 'Du lịch', { personal: false });
    let listed = LIST;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) !== '/api/workspaces') {
          throw new Error(`Unexpected ${String(input)}`);
        }
        if (init?.method === 'POST') {
          listed = [...LIST, created];
          return jsonResponse(created, 201);
        }
        return jsonResponse({ workspaces: listed });
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(
      () => ({
        active: useActiveWorkspace(),
        create: useCreateWorkspaceMutation(),
      }),
      { wrapper: wrapper() },
    );
    await waitFor(() =>
      expect(result.current.active.workspaceId).toBe(PERSONAL),
    );

    await act(() => result.current.create.mutateAsync({ name: 'Du lịch' }));

    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === 'POST',
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'Du lịch' });
    expect(result.current.active.workspaceId).toBe(NEW);
    expect(getWorkspaceSwitchCount()).toBe(1);
  });
});
