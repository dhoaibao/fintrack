import { LanguageProvider } from '@fintrack/ui';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ITEM_COPY } from './copy.js';
import { NoProviderNotice, Samples, SentenceInput } from './panel-parts.js';

const CASES = [
  {
    language: 'en' as const,
    placeholder: 'coffee 35k cash, grab 52k momo',
    samples: ['salary 28m vcb', 'fuel 80k', 'electricity 1.25m yesterday'],
    rules: '“35k”, “2.5m”, “150,000”',
    unreadable: 'The amount is not right, for example 35k or 2.5m.',
  },
  {
    language: 'vi' as const,
    placeholder: 'cf 35k tiền mặt, grab 52k momo',
    samples: ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua'],
    rules: '“35k”, “2tr5”, “3 củ”',
    unreadable: 'Số tiền chưa đúng, ví dụ 35k hoặc 2tr5.',
  },
];

describe.each(CASES)(
  'the sample inputs of quick add in $language',
  ({ language, placeholder, samples, rules, unreadable }) => {
    it('quotes inputs of that language and picks the one pressed', async () => {
      const onPick = vi.fn();
      render(
        <LanguageProvider language={language}>
          <SentenceInput
            ref={null}
            value=""
            onChange={vi.fn()}
            onParse={vi.fn()}
            canParse={false}
          />
          <Samples onPick={onPick} />
          <NoProviderNotice onAdd={vi.fn()} />
        </LanguageProvider>,
      );

      expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe(
        placeholder,
      );
      for (const sample of samples) {
        await userEvent.click(screen.getByRole('button', { name: sample }));
        expect(onPick).toHaveBeenLastCalledWith(sample);
      }
      expect(document.body.textContent).toContain(rules);
      expect(ITEM_COPY[language].unreadableAmount).toBe(unreadable);
    });
  },
);
