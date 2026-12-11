import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, LANGUAGES, languageSchema } from './i18n.js';

describe('languageSchema', () => {
  it('accepts Vietnamese and English', () => {
    expect(LANGUAGES.map((each) => languageSchema.parse(each))).toEqual([
      'vi',
      'en',
    ]);
  });

  it.each(['fr', 'VI', 'en-US', '', null, undefined])('refuses %j', (value) => {
    expect(languageSchema.safeParse(value).success).toBe(false);
  });

  it('is Vietnamese for someone who never chose', () => {
    expect(DEFAULT_LANGUAGE).toBe('vi');
  });
});
