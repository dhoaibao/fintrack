import { createContext, useContext } from 'react';

/** What a screen with a header of its own takes over from the shell (ADR-048). */
export interface ShellActions {
  openSearch: () => void;
  openNotifications: () => void;
  /** Unread notifications, for the dot of the bell. */
  unread: number;
}

export const ShellContext = createContext<ShellActions | null>(null);

export function useShell(): ShellActions {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('useShell needs the app shell');
  return shell;
}
