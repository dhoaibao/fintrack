import { describe, expect, it } from 'vitest';

// Colors must come from theme.css (DESIGN.md), so UI sources may not spell
// one out or reach for Tailwind's default palette.
const sources = import.meta.glob<string>(
  [
    './**/*.{ts,tsx,css}',
    '../../../apps/web/src/**/*.{ts,tsx,css}',
    '!**/*.spec.{ts,tsx}',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const PREFIXES =
  'bg|text|border|ring|ring-offset|fill|stroke|outline|from|via|to|shadow|caret|accent|decoration|divide|placeholder';
const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';

const FORBIDDEN: [string, RegExp][] = [
  ['a hex color', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i],
  ['a color function', /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i],
  [
    'a default palette class',
    new RegExp(`(?<![\\w-])(?:${PREFIXES})-(?:${PALETTE})-\\d{2,3}(?!\\d)`),
  ],
  [
    'a default white or black class',
    new RegExp(`(?<![\\w-])(?:${PREFIXES})-(?:white|black)(?![\\w-])`),
  ],
];

const violations = (text: string) =>
  FORBIDDEN.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

describe('design tokens', () => {
  it('reads the UI and web sources', () => {
    const paths = Object.keys(sources);

    expect(paths).toContain('./styles.css');
    expect(paths.some((path) => path.includes('apps/web/src/'))).toBe(true);
    expect(paths.filter((path) => sources[path] === '')).toEqual([]);
  });

  it.each(Object.entries(sources))('%s uses only tokens', (_path, text) => {
    expect(violations(text)).toEqual([]);
  });

  it.each([
    'color: #F1F5F9',
    'color: #fff;',
    'box-shadow: 0 0 0 4px rgba(37, 84, 230, 0.16)',
    'className="bg-slate-100"',
    'className="hover:text-white"',
  ])('catches %s', (text) => {
    expect(violations(text)).not.toEqual([]);
  });

  it.each([
    'bg-tint-sky-bg text-tint-sky-fg',
    'bg-ink-100 text-success-fg bg-card text-primary-foreground',
    "getElementById('root')",
    'color: var(--hero-currency)',
  ])('allows %s', (text) => {
    expect(violations(text)).toEqual([]);
  });
});
