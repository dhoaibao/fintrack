/** The choice of the display language on the signed-out screen (ADR-090). */
import type { Language } from '@fintrack/shared';
import { SegmentedControl, useCopy, useLanguage } from '@fintrack/ui';
import { chooseLanguage } from '../lib/language.js';
import { AUTH_COPY } from './copy.js';

// Each by its own name, so that it can be found from the other one.
const OPTIONS = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
];

export function LanguageChoice() {
  const language = useLanguage();
  const { language: label } = useCopy(AUTH_COPY);
  return (
    <div className="flex justify-center">
      <SegmentedControl
        label={label}
        options={OPTIONS}
        value={language}
        onValueChange={(value) => chooseLanguage(value as Language)}
      />
    </div>
  );
}
