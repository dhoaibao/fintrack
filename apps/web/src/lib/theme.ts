import { useEffect, useSyncExternalStore } from 'react';
import { FEATURES } from './features.js';
import { useMediaQuery } from './use-media-query.js';

export type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system';

// The script in index.html reads this key too, and in the same way.
export const THEME_KEY = 'fintrack.theme';
const SYSTEM_DARK = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();
// A choice the device could not keep still holds until the page closes.
let unkept: ThemeChoice | null = null;

function readChoice(): ThemeChoice {
  if (unkept) return unkept;
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // Storage that cannot be read leaves the theme of the product.
  }
  return 'light';
}

function chooseTheme(choice: ThemeChoice) {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
    unkept = null;
  } catch {
    unkept = choice;
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab may choose.
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The theme this device chose, and the one in effect. */
export function useTheme() {
  const choice = useSyncExternalStore<ThemeChoice>(
    subscribe,
    readChoice,
    () => 'light',
  );
  const systemDark = useMediaQuery(SYSTEM_DARK);
  const theme: Theme =
    choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
  return { choice, theme, choose: chooseTheme };
}

/**
 * Keeps the theme in effect on the page, after the script in index.html has set
 * it for the first paint. While the choice is closed, this sets nothing.
 */
export function useAppliedTheme() {
  const { theme } = useTheme();
  useEffect(() => {
    if (!FEATURES.themeChoice) return;
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}
