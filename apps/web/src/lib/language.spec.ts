import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { languageInEffect } from './language-in-effect.js';
import { LANGUAGE_KEY, useAppLanguage, useChooseLanguage } from './language.js';

const features = vi.hoisted(() => ({ languageChoice: true }));
const useSessionMock = vi.hoisted(() => vi.fn());
const updateUserMock = vi.hoisted(() => vi.fn());

vi.mock('./features.js', () => ({ FEATURES: features }));
vi.mock('./auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    updateUser: updateUserMock,
  },
}));

const signedOut = { data: null };
const account = (language: string) => ({
  data: { user: { id: 'u1', language } },
});

describe('the language in effect', () => {
  beforeEach(() => {
    features.languageChoice = true;
    useSessionMock.mockReturnValue(signedOut);
    updateUserMock.mockResolvedValue({ data: {}, error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  const effective = () => renderHook(() => useAppLanguage()).result.current;

  it('is Vietnamese for someone who never chose', () => {
    expect(effective()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
  });

  it('is the choice of the device while signed out', () => {
    window.localStorage.setItem(LANGUAGE_KEY, 'en');
    expect(effective()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(languageInEffect()).toBe('en');
  });

  it('reads past a value of the device that is no language', () => {
    window.localStorage.setItem(LANGUAGE_KEY, 'fr');
    expect(effective()).toBe('vi');
  });

  it('is the language of the account, which the device then remembers', () => {
    window.localStorage.setItem(LANGUAGE_KEY, 'vi');
    useSessionMock.mockReturnValue(account('en'));
    expect(effective()).toBe('en');
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('en');
  });

  it('is Vietnamese for everyone while the choice is closed', () => {
    features.languageChoice = false;
    window.localStorage.setItem(LANGUAGE_KEY, 'en');
    useSessionMock.mockReturnValue(account('en'));
    expect(effective()).toBe('vi');
    expect(languageInEffect()).toBe('vi');
  });

  it('holds a choice that the device could not keep', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => ({
      language: useAppLanguage(),
      choose: useChooseLanguage(),
    }));
    expect(result.current.language).toBe('vi');

    await act(() => result.current.choose('en'));

    expect(result.current.language).toBe('en');
    expect(updateUserMock).not.toHaveBeenCalled();
    // Choosing Vietnamese again lets go of what was held.
    vi.restoreAllMocks();
    await act(() => result.current.choose('vi'));
    expect(result.current.language).toBe('vi');
  });

  it('keeps the choice of a signed-in user on the account', async () => {
    useSessionMock.mockReturnValue(account('vi'));
    const { result } = renderHook(() => useChooseLanguage());

    let kept = false;
    await act(async () => {
      kept = await result.current('en');
    });

    expect(kept).toBe(true);
    expect(updateUserMock).toHaveBeenCalledWith({ language: 'en' });
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('en');
  });

  it.each([
    ['refuses it', () => Promise.resolve({ error: { status: 400 } })],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])('changes nothing when the account %s', async (_what, answer) => {
    window.localStorage.setItem(LANGUAGE_KEY, 'vi');
    useSessionMock.mockReturnValue(account('vi'));
    updateUserMock.mockImplementation(answer);
    const { result } = renderHook(() => useChooseLanguage());

    let kept = true;
    await act(async () => {
      kept = await result.current('en');
    });

    expect(kept).toBe(false);
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('vi');
  });

  it('refetches what the server sent once the account takes the choice', async () => {
    useSessionMock.mockReturnValue(account('vi'));
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useChooseLanguage(), { wrapper });

    await act(async () => {
      await result.current('en');
    });
    expect(invalidate).toHaveBeenCalledTimes(1);

    updateUserMock.mockResolvedValue({ error: { status: 400 } });
    await act(async () => {
      await result.current('vi');
    });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('has nothing to refetch for someone signed out', async () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useChooseLanguage(), { wrapper });

    await act(async () => {
      expect(await result.current('en')).toBe(true);
    });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
