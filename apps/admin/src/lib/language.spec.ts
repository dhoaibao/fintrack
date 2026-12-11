import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { languageInEffect } from './language-in-effect.js';
import { chooseLanguage, LANGUAGE_KEY, useAdminLanguage } from './language.js';

const features = vi.hoisted(() => ({ languageChoice: true }));
const useSessionMock = vi.hoisted(() => vi.fn());

vi.mock('./features.js', () => ({ FEATURES: features }));
vi.mock('./auth-client.js', () => ({
  authClient: { useSession: () => useSessionMock() },
}));

const account = (language: string) => ({
  data: { user: { id: 'u1', language } },
});

describe('the language of the admin app', () => {
  beforeEach(() => {
    features.languageChoice = true;
    useSessionMock.mockReturnValue({ data: null });
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  const effective = () => renderHook(() => useAdminLanguage()).result.current;

  it('is Vietnamese for someone who never chose', () => {
    expect(effective()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(document.title).toBe('FinTrack Quản trị');
  });

  it('is the choice of the device while signed out', () => {
    const { result } = renderHook(() => useAdminLanguage());

    act(() => chooseLanguage('en'));

    expect(result.current).toBe('en');
    expect(languageInEffect()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('FinTrack Admin');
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
});
