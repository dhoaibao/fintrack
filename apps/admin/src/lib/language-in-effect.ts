import { DEFAULT_LANGUAGE, type Language } from '@fintrack/shared';

/**
 * The language in effect, for the text written outside React: the message of
 * an API error is made where the answer is read.
 */
let inEffect: Language = DEFAULT_LANGUAGE;

export function languageInEffect(): Language {
  return inEffect;
}

export function keepLanguageInEffect(language: Language): void {
  inEffect = language;
}
