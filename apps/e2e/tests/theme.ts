import type { Page } from '@playwright/test';

/**
 * Keeps a choice of theme on the device before any script of a page runs, on
 * every page that this one loads (ADR-059).
 */
export async function storeTheme(
  page: Page,
  choice: 'light' | 'dark' | 'system',
) {
  // The tests have no DOM types, so the page gets its code as text.
  await page.addInitScript({
    content: `window.localStorage.setItem('fintrack.theme', '${choice}')`,
  });
}
