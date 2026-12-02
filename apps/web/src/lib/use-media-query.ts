import { useCallback, useSyncExternalStore } from 'react';

// "Layout of the redesign" in docs/DESIGN.md.
/** Below it the shell is a phone's. */
export const PHONE_QUERY = '(max-width: 767px)';
/** The width from which the sidebar can stand open. */
export const WIDE_QUERY = '(min-width: 1280px)';

/** Whether a media query holds, kept up to date. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
