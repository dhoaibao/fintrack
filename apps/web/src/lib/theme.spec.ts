import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_KEY, useAppliedTheme, useTheme } from './theme.js';

const flags = vi.hoisted(() => ({ themeChoice: false }));

vi.mock('./features.js', () => ({ FEATURES: flags }));

/** A system whose color scheme a test can change. */
function stubSystem() {
  const listeners = new Set<() => void>();
  const system = { dark: false };
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (media) =>
      ({
        media,
        get matches() {
          return media === '(prefers-color-scheme: dark)' && system.dark;
        },
        addEventListener: (_type: string, listener: () => void) =>
          listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) =>
          listeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
  return (dark: boolean) => {
    system.dark = dark;
    act(() => listeners.forEach((listener) => listener()));
  };
}

const applied = () => document.documentElement.dataset.theme;
const render = () =>
  renderHook(() => {
    useAppliedTheme();
    return useTheme();
  });

describe('theme', () => {
  beforeEach(() => {
    flags.themeChoice = true;
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => vi.restoreAllMocks());

  it('is Light until the device chooses', () => {
    const { result } = render();

    expect(result.current.choice).toBe('light');
    expect(applied()).toBe('light');
  });

  it.each(['dark', 'light'] as const)('puts %s on the page', (choice) => {
    const { result } = render();

    act(() => result.current.choose(choice));

    expect(applied()).toBe(choice);
    expect(window.localStorage.getItem(THEME_KEY)).toBe(choice);
  });

  it('follows the system while "system" is chosen', () => {
    const setSystemDark = stubSystem();
    const { result } = render();

    act(() => result.current.choose('system'));
    expect(applied()).toBe('light');

    setSystemDark(true);
    expect(applied()).toBe('dark');
    expect(result.current.theme).toBe('dark');
  });

  it('keeps the choice over a reload', () => {
    const first = render();
    act(() => first.result.current.choose('dark'));
    first.unmount();
    delete document.documentElement.dataset.theme;

    const second = render();

    expect(second.result.current.choice).toBe('dark');
    expect(applied()).toBe('dark');
  });

  it('holds a choice that the device cannot keep', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    const { result } = render();

    act(() => result.current.choose('dark'));

    expect(applied()).toBe('dark');
  });

  it('sets nothing while the choice is closed', () => {
    flags.themeChoice = false;
    window.localStorage.setItem(THEME_KEY, 'dark');

    const { result } = render();
    act(() => result.current.choose('dark'));

    expect(applied()).toBeUndefined();
  });
});
