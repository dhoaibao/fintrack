/** The choice of the display language, signed in or out (ADR-090). */
import type { Language } from '@fintrack/shared';
import { SegmentedControl, useLanguage } from '@fintrack/ui';
import { useChooseLanguage } from '../lib/language.js';

// Each by its own name, so that it can be found from the other one.
const OPTIONS = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
];

export function LanguageChoice({
  label,
  onRefused,
}: {
  label: string;
  /** The account did not take the choice. */
  onRefused?: () => void;
}) {
  const language = useLanguage();
  const choose = useChooseLanguage();
  return (
    <SegmentedControl
      label={label}
      options={OPTIONS}
      value={language}
      onValueChange={(value) => {
        void choose(value as Language).then((kept) => {
          if (!kept) onRefused?.();
        });
      }}
    />
  );
}
