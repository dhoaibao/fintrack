import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMAIL_TOKENS } from './email-theme.js';

const css = readFileSync(
  new URL('../../../../packages/ui/src/theme.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first block that `selector` opens on its own line. */
function declarations(selector: string): [string, string][] {
  const block = new RegExp(`^${selector}\\s*\\{([^}]*)\\}`, 'm');
  const body = css.match(block)?.[1];
  if (body === undefined) throw new Error(`theme.css has no ${selector}`);
  return [...body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
    match[1]!,
    match[2]!.trim(),
  ]);
}

// Light colors are in `:root`, and the font and the radii in `@theme`.
const light = new Map([...declarations(':root'), ...declarations('@theme')]);

describe('the token values that email copies', () => {
  it.each(Object.entries(EMAIL_TOKENS))(
    '%s has the Light value of theme.css',
    (name, value) => {
      expect(light.get(name)).toBe(value);
    },
  );
});
