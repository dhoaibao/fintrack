import { describe, expect, it } from 'vitest';

// Colors must come from theme.css (DESIGN.md), so UI sources may not spell
// one out or reach for Tailwind's default palette.
const sources = import.meta.glob<string>(
  [
    './**/*.{ts,tsx,css}',
    '../../../apps/web/src/**/*.{ts,tsx,css}',
    '!**/*.spec.{ts,tsx}',
    // The one file that holds the values.
    '!./theme.css',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';

// White and black have no shade number, so they need the list of utilities
// that take a color: "font-black" is a weight.
const COLOR_UTILITIES =
  'bg|text|text-shadow|border(?:-[trblxyse])?|ring|ring-offset|inset-ring|shadow|inset-shadow|drop-shadow|fill|stroke|outline|from|via|to|caret|accent|decoration|divide(?:-[xy])?|placeholder';

// The named colors of CSS Color Module Level 4.
const NAMED_COLORS = `
  aliceblue antiquewhite aqua aquamarine azure beige bisque black
  blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate
  coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
  darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange
  darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray
  darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
  dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold
  goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
  khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral
  lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink
  lightsalmon lightseagreen lightskyblue lightslategray lightslategrey
  lightsteelblue lightyellow lime limegreen linen magenta maroon
  mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
  mediumslateblue mediumspringgreen mediumturquoise mediumvioletred
  midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
  olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise
  palevioletred papayawhip peachpuff peru pink plum powderblue purple
  rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen
  seashell sienna silver skyblue slateblue slategray slategrey snow springgreen
  steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke
  yellow yellowgreen
`
  .trim()
  .split(/\s+/)
  .join('|');

// A whole word inside brackets; "_" stands for a space there, and a hyphen
// keeps token names such as var(--tint-green-bg) out.
const NAMED = `(?<![a-z-])(?:${NAMED_COLORS})(?![a-z-])`;
// No spaces or quotes, so that code such as ['red'] is not read as a class.
const INSIDE = `[^\\]\\s'"\`]*`;

const FORBIDDEN: [string, RegExp][] = [
  ['a hex color', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i],
  // "_" is a space in an arbitrary value, so a name may stand right after it.
  [
    'a color function',
    /(?<![a-z0-9-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i,
  ],
  [
    // No default palette name is a token name, so any utility prefix counts.
    'a default palette class',
    new RegExp(`(?<![\\w-])[a-z][a-z-]*-(?:${PALETTE})-\\d{2,3}(?!\\d)`),
  ],
  [
    'a default white or black class',
    new RegExp(`(?<![\\w-])(?:${COLOR_UTILITIES})-(?:white|black)(?![\\w-])`),
  ],
  [
    'a named color in an arbitrary value',
    new RegExp(`(?<=[a-z0-9]-)\\[${INSIDE}?${NAMED}${INSIDE}\\]`, 'i'),
  ],
  [
    'a named color in an arbitrary property',
    new RegExp(`\\[[a-z-]+:${INSIDE}?${NAMED}${INSIDE}\\]`, 'i'),
  ],
];

const stylesheets = import.meta.glob<string>(
  ['./**/*.css', '../../../apps/web/src/**/*.css'],
  { query: '?raw', import: 'default', eager: true },
);

/** The bodies of the blocks that open with `selector {`, comments removed. */
const blocks = (css: string, selector: string) => {
  const open = `\n${selector} {`;
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(open)
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('\n}')));
};

const declared = (body: string) =>
  [...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!);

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
    'className="border-t-red-500"',
    'className="hover:border-x-slate-200"',
    'className="inset-ring-sky-300/50"',
    'className="border-b-white"',
    'className="text-[red]"',
    'className="bg-[color:tomato]"',
    'className="[color:navy]"',
    'className="shadow-[0_0_0_1px_Black]"',
    'className="shadow-[0_1px_2px_rgb(15_23_42/0.2)]"',
  ])('catches %s', (text) => {
    expect(violations(text)).not.toEqual([]);
  });

  it.each([
    'bg-tint-sky-bg text-tint-sky-fg',
    'bg-ink-100 text-success-fg bg-card text-primary-foreground',
    "getElementById('root')",
    'color: var(--hero-currency)',
    'bg-tint-green-bg whitespace-nowrap font-black bg-scrim',
    'text-[13px] text-[color:var(--hero-currency)] bg-[transparent]',
    'grid-cols-[minmax(0,auto)] has-[[data-amount]:focus]:shadow-focus-ring',
    "const tones = ['red', 'tan']; const byName: { [key:string]: string } = {};",
  ])('allows %s', (text) => {
    expect(violations(text)).toEqual([]);
  });
});

describe('themes', () => {
  const theme = stylesheets['./theme.css']!;
  // The first :root block is the Light theme of the redesign.
  const [light, ...otherRoots] = blocks(theme, ':root').map(declared);
  const [dark] = blocks(theme, "[data-theme='dark']").map(declared);
  const tints = blocks(theme, '@theme')
    .flatMap(declared)
    .filter((name) => name.startsWith('--color-tint-'));

  it('finds the Light block, the Dark block, and the tint pairs', () => {
    expect(light).toContain('--bg');
    expect(dark).toContain('--bg');
    expect(tints).toHaveLength(16);
  });

  it('gives every color and elevation a Light and a Dark value', () => {
    expect([...dark!].sort()).toEqual([...light!, ...tints].sort());
  });

  // A later :root block would win over the Dark one on the html element.
  it('declares no redesign token again for screens not yet redesigned', () => {
    expect(otherRoots.flat().filter((name) => light!.includes(name))).toEqual(
      [],
    );
  });

  it.each(Object.entries(stylesheets))(
    '%s does not follow the color scheme of the system',
    (_path, css) => {
      expect(css).not.toMatch(/@media[^{]*prefers-color-scheme/);
    },
  );

  const valueIn = (selector: string, name: string) =>
    blocks(theme, selector)
      .map((body) => new RegExp(`\\s${name}:([^;]+);`).exec(body)?.[1]?.trim())
      .find((value) => value !== undefined);

  it.each([
    ['--danger-soft', '#fee2e2', 'rgb(248 113 113 / 0.14)'],
    ['--backdrop', 'rgb(17 19 43 / 0.42)', 'rgb(0 0 0 / 0.6)'],
    ['--primary-soft-strong', '#e0e3ff', 'rgb(129 140 248 / 0.22)'],
    ['--elevation-add', '0 10px 20px -8px #4f46e5', '0 10px 20px -8px #818cf8'],
    [
      '--elevation-popover',
      '0 16px 40px -12px rgb(0 0 0 / 0.22), 0 2px 6px rgb(0 0 0 / 0.05)',
      '0 16px 40px -12px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.3)',
    ],
    [
      '--elevation-segment',
      '0 1px 2px rgb(0 0 0 / 0.08)',
      '0 1px 2px rgb(0 0 0 / 0.4)',
    ],
    [
      '--halo-field',
      '0 0 0 3px rgb(79 70 229 / 0.25)',
      '0 0 0 3px rgb(129 140 248 / 0.25)',
    ],
    [
      '--halo-button',
      '0 0 0 3px rgb(79 70 229 / 0.35)',
      '0 0 0 3px rgb(129 140 248 / 0.35)',
    ],
    [
      '--halo-error',
      '0 0 0 3px rgb(185 28 28 / 0.18)',
      '0 0 0 3px rgb(248 113 113 / 0.18)',
    ],
  ])('holds %s in Light and in Dark', (name, inLight, inDark) => {
    expect(valueIn(':root', name)).toBe(inLight);
    expect(valueIn("[data-theme='dark']", name)).toBe(inDark);
  });

  it.each([
    ['--color-danger-strong', '#dc2626'],
    ['--color-on-danger', '#ffffff'],
    ['--radius-sheet', '24px'],
    ['--radius-band', '28px'],
    ['--color-knob', '#ffffff'],
    ['--shadow-knob', '0 1px 2px rgb(0 0 0 / 0.25)'],
    ['--radius-segment', '7px'],
  ])('holds %s once, for both themes', (name, value) => {
    expect(valueIn('@theme', name)).toBe(value);
  });

  it('keys the dark variant on the theme attribute', () => {
    expect(stylesheets['./styles.css']).toContain(
      "@custom-variant dark (&:where([data-theme='dark'], [data-theme='dark'] *));",
    );
  });
});

describe('colors that are the same in both themes', () => {
  const theme = stylesheets['./theme.css']!;

  it.each([
    ['--color-on-wallet', '#ffffff'],
    ['--color-wallet-shade', 'rgb(0 0 0 / 0.22)'],
    ['--color-band-label', '#c7c9f5'],
    ['--color-band-muted', '#a5a8d6'],
    ['--color-band-good-soft', 'rgb(74 222 128 / 0.16)'],
    ['--color-on-band-avatar', '#4338ca'],
  ])('holds %s once', (name, value) => {
    const values = [
      ...theme.matchAll(new RegExp(`\\s${name}:([^;]+);`, 'g')),
    ].map((match) => match[1]!.trim());

    expect(values).toEqual([value]);
  });
});
