import {
  DEFAULT_LANGUAGE,
  languageSchema,
  type Language,
} from '@fintrack/shared';
import { QueryClientContext } from '@tanstack/react-query';
import { useContext, useEffect, useSyncExternalStore } from 'react';
import { authClient } from './auth-client.js';
import { FEATURES } from './features.js';
import { keepLanguageInEffect } from './language-in-effect.js';

export const LANGUAGE_KEY = 'fintrack.language';

const listeners = new Set<() => void>();
// A choice the device could not keep still holds until the page closes.
let unkept: Language | null = null;

function parse(value: unknown): Language | null {
  const parsed = languageSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function readDevice(): Language | null {
  if (unkept) return unkept;
  try {
    return parse(window.localStorage.getItem(LANGUAGE_KEY));
  } catch {
    return null;
  }
}

function keepOnDevice(language: Language) {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
    unkept = null;
  } catch {
    unkept = language;
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab may choose.
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * The language in effect (ADR-090): the account's, else the device's, else
 * Vietnamese. While the choice is closed it is Vietnamese for everyone. The
 * page and the text written outside React follow it.
 */
export function useAppLanguage(): Language {
  const { data: session } = authClient.useSession();
  const device = useSyncExternalStore(subscribe, readDevice, () => null);
  const account = parse(session?.user?.language);
  const language = FEATURES.languageChoice
    ? (account ?? device ?? DEFAULT_LANGUAGE)
    : DEFAULT_LANGUAGE;

  // Set while rendering: a screen below may word a message in this same pass.
  keepLanguageInEffect(language);

  // The device remembers the account's, for the screens after a sign-out.
  useEffect(() => {
    if (!FEATURES.languageChoice || !account) return;
    if (account !== readDevice()) keepOnDevice(account);
  }, [account]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return language;
}

/**
 * Keeps a choice on the device, and first on the account of whoever is signed
 * in. Answers false when the account did not take it, which changes nothing.
 */
export function useChooseLanguage() {
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  // Not `useQueryClient`: the sign-in screens have no client, and need none.
  const queryClient = useContext(QueryClientContext);

  return async (language: Language): Promise<boolean> => {
    if (signedIn) {
      try {
        const { error } = await authClient.updateUser({ language });
        if (error) return false;
      } catch {
        return false;
      }
    }
    keepOnDevice(language);
    // The server names the default categories in the reader's language, so what
    // it has already sent is stale. Signed out, nothing was fetched.
    if (signedIn) void queryClient?.invalidateQueries();
    return true;
  };
}
