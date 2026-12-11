import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import {
  defineCopy,
  LanguageProvider,
  useCopy,
  useLanguage,
} from './language.js';

const COPY = defineCopy(
  {
    title: 'Cài đặt',
    greeting: (name: string) => `Chào ${name}`,
    options: [{ value: 'a', label: 'Một' }],
  },
  {
    title: 'Settings',
    greeting: (name: string) => `Hello ${name}`,
    options: [{ value: 'a', label: 'One' }],
  },
);

const english = ({ children }: { children: ReactNode }) => (
  <LanguageProvider language="en">{children}</LanguageProvider>
);

describe('useCopy', () => {
  it('reads Vietnamese without a provider', () => {
    const { result } = renderHook(() => [useLanguage(), useCopy(COPY).title]);
    expect(result.current).toEqual(['vi', 'Cài đặt']);
  });

  it('reads the language of the provider', () => {
    const { result } = renderHook(() => useCopy(COPY), { wrapper: english });
    expect(result.current.title).toBe('Settings');
    expect(result.current.greeting('Lan')).toBe('Hello Lan');
    expect(result.current.options[0]?.label).toBe('One');
  });
});

describe('defineCopy', () => {
  // The type check is the test: an unused expectation fails it.
  it('refuses English that does not have the shape of Vietnamese', () => {
    defineCopy(
      { title: 'Cài đặt', retry: 'Thử lại' },
      // @ts-expect-error: no `retry`
      { title: 'Settings' },
    );
    defineCopy(
      { title: 'Cài đặt' },
      // @ts-expect-error: a part that Vietnamese does not name
      { title: 'Settings', retry: 'Retry' },
    );
    defineCopy(
      { count: (n: number) => `${n} ví` },
      // @ts-expect-error: text where Vietnamese has a function
      { count: 'wallets' },
    );
    defineCopy(
      { options: ['Sáng', 'Tối'] },
      // @ts-expect-error: one option fewer than Vietnamese lists
      { options: ['Light'] },
    );
    defineCopy(
      { options: ['Sáng', 'Tối'] },
      // @ts-expect-error: one option more than Vietnamese lists
      { options: ['Light', 'Dark', 'System'] },
    );
  });
});
