import { DEFAULT_LANGUAGE, type Language } from '@fintrack/shared';
import { createContext, useContext, type ReactNode } from 'react';

/** The text of something, once in each language. */
export type Copy<T> = Readonly<Record<Language, T>>;

/** `T` with any text where it names some: the shape English has to keep. */
export type SameShape<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends (...args: infer A) => infer R
        ? (...args: A) => SameShape<R>
        : // A tuple stays one, so that English lists as many parts.
          { -readonly [K in keyof T]: SameShape<T[K]> };

/** Vietnamese names the shape; English that misses a part of it is a type error. */
export function defineCopy<const T>(
  vi: T,
  en: SameShape<NoInfer<T>>,
): Copy<SameShape<T>> {
  return { vi: vi as SameShape<T>, en: en as SameShape<T> };
}

// Without a provider the text is Vietnamese, the language of the product.
const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

export interface LanguageProviderProps {
  language: Language;
  children: ReactNode;
}

export function LanguageProvider({
  language,
  children,
}: LanguageProviderProps) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** The half of the text that the language in effect reads. */
export function useCopy<T>(copy: Copy<T>): T {
  return copy[useLanguage()];
}
