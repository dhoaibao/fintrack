import { parseWithRules } from '@fintrack/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { keepLanguageInEffect } from '../lib/language-in-effect.js';
import { confidenceBadge, toDraft } from './draft.js';
import { describeQuickAddError, unknownSaveText } from './errors.js';
import { chainLine, describeFallback } from './fallback-copy.js';
import { formatDraftDate } from './item-card.js';

afterEach(() => keepLanguageInEffect('vi'));

describe('the words of quick add in English', () => {
  it('words a failed request in the language in effect', () => {
    keepLanguageInEffect('en');

    expect(describeQuickAddError(new TypeError('offline'))).toBe(
      'Could not connect. Check your network and try again.',
    );
    expect(describeQuickAddError(new Error('x'))).toBe(
      'Something went wrong. Please try again.',
    );
    expect(unknownSaveText()).toContain('nothing will be saved twice');
  });

  it('names the providers that failed and the chain', () => {
    const attempt = (name: string) => ({
      id: name,
      name,
      outcome: 'timeout' as const,
      httpStatus: null,
    });

    expect(
      describeFallback(
        [attempt('Claude'), attempt('GPT'), attempt('Gemini')],
        'en',
      ),
    ).toEqual({
      title: 'Claude did not respond',
      text: 'Tried GPT and Gemini, then used the built-in rules. The results may be less accurate.',
    });
    expect(chainLine([], 'en')).toBe('Using the rules');
    expect(chainLine([{ name: 'Claude', enabled: true }], 'en')).toBe(
      'Claude · backup: rules',
    );
  });

  it('words an outcome that is not a timeout and joins three names', () => {
    const failed = (name: string) => ({
      id: name,
      name,
      outcome: 'network_error' as const,
      httpStatus: null,
    });

    expect(
      describeFallback(['Claude', 'GPT', 'Gemini', 'Groq'].map(failed), 'en'),
    ).toEqual({
      title: 'Claude: Could not connect',
      text: 'Tried GPT, Gemini, and Groq, then used the built-in rules. The results may be less accurate.',
    });
  });

  it('labels an item that needs an answer and its day', () => {
    const [parsed] = parseWithRules('35k', {
      today: '2026-12-11',
      wallets: [],
      categories: [],
      merchantRules: [],
    });
    const draft = toDraft({ text: '35k', parsed: parsed! }, 0);

    expect(confidenceBadge(draft, 'en')?.label).toBe('Needs your confirmation');
    expect(formatDraftDate('2026-12-10', '2026-12-11', 'en')).toBe('Yesterday');
    expect(formatDraftDate('2026-12-01', '2026-12-11', 'en')).toBe(
      '01/12/2026',
    );
  });
});
