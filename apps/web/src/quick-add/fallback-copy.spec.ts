import { describe, expect, it } from 'vitest';
import { chainLine } from './fallback-copy.js';

const profile = (name: string, enabled = true) => ({ name, enabled });

describe('chainLine', () => {
  it.each<[string, ReturnType<typeof profile>[] | undefined, string | null]>([
    ['an unread list', undefined, null],
    ['no profile', [], null],
    ['no enabled profile', [profile('Claude', false)], null],
    ['one profile', [profile('Claude')], 'Claude'],
    [
      'the first two enabled ones',
      [profile('A', false), profile('B'), profile('C'), profile('D')],
      'B · dự phòng: C',
    ],
  ])('names %s', (_case, providers, line) => {
    expect(chainLine(providers)).toBe(line);
  });

  it('says it in English too', () => {
    expect(chainLine([profile('B'), profile('C')], 'en')).toBe('B · backup: C');
  });
});
