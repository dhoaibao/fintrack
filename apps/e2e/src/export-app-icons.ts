// Renders the app icon exports of the web app from the SVG sources in
// apps/web/icons, with the installed Google Chrome that the browser e2e uses,
// so that no image library is needed (ADR-043). Run it after changing a
// source: bun run --filter @fintrack/e2e icons
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SOURCES = new URL('../../web/icons/', import.meta.url);
const TARGET = new URL('../../web/public/', import.meta.url);

/** A file of the export list, its source, and its size in pixels. */
const EXPORTS = [
  ['favicon-16.png', 'icon-16.svg', 16],
  ['favicon-32.png', 'icon.svg', 32],
  // iOS rounds the corners itself, so this one is full bleed.
  ['apple-touch-icon.png', 'icon-maskable.svg', 180],
  ['icon-192.png', 'icon.svg', 192],
  ['icon-512.png', 'icon.svg', 512],
  ['icon-maskable-512.png', 'icon-maskable.svg', 512],
] as const;

await mkdir(TARGET, { recursive: true });
await copyFile(new URL('icon.svg', SOURCES), new URL('favicon.svg', TARGET));

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  for (const [file, source, size] of EXPORTS) {
    const svg = await readFile(new URL(source, SOURCES), 'utf8');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({
      path: fileURLToPath(new URL(file, TARGET)),
      // The corners outside the rounded ground stay transparent.
      omitBackground: true,
    });
    console.log(`${file} ${size}x${size}`);
  }
} finally {
  await browser.close();
}
