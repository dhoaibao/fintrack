import { afterEach, describe, expect, it } from 'vitest';
import { ApiRequestError } from '../lib/api.js';
import { keepLanguageInEffect } from '../lib/language-in-effect.js';
import { confidenceBadge, toDraft } from './draft.js';
import { describeQuickAddError, unknownSaveText } from './errors.js';
import { chainLine } from './fallback-copy.js';
import { formatDraftDate } from './item-card.js';
import { readSentence } from './test-reader.js';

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

  it('names the chain', () => {
    expect(chainLine([], 'en')).toBeNull();
    expect(chainLine([{ name: 'Claude', enabled: true }], 'en')).toBe('Claude');
  });

  it('says what to do when AI gave no result', () => {
    keepLanguageInEffect('en');

    expect(
      describeQuickAddError(new ApiRequestError(409, 'AI_NO_RESULT')),
    ).toBe(
      'AI could not read this. Try again, add or check an API key under AI providers, or add the transaction by hand.',
    );
  });

  it('labels an item that needs an answer and its day', () => {
    const [item] = readSentence('35k', { today: '2026-12-11', wallets: [] });
    const draft = toDraft(item!, 0);

    expect(confidenceBadge(draft, 'en')?.label).toBe('Needs your confirmation');
    expect(formatDraftDate('2026-12-10', '2026-12-11', 'en')).toBe('Yesterday');
    expect(formatDraftDate('2026-12-01', '2026-12-11', 'en')).toBe(
      '01/12/2026',
    );
  });
});
