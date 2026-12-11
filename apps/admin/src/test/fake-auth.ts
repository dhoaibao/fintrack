import { useSyncExternalStore } from 'react';
import { vi, type Mock } from 'vitest';

type Session = { user: { id: string; language?: string } } | null;

let session: Session = null;
const listeners = new Set<() => void>();

export function setSession(userId: string | null, language?: string) {
  session = userId === null ? null : { user: { id: userId, language } };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type SignIn = (input: {
  email: string;
  password: string;
}) => Promise<{ error: { code: string } | null }>;

/** Stands in for `authClient`: signing out ends the session it holds. */
export const fakeAuthClient: {
  useSession: () => { data: Session; isPending: boolean };
  signIn: { email: Mock<SignIn> };
  signOut: Mock<() => Promise<unknown>>;
} = {
  useSession: () => ({
    data: useSyncExternalStore(subscribe, () => session),
    isPending: false,
  }),
  signIn: { email: vi.fn<SignIn>() },
  signOut: vi.fn(async () => {
    setSession(null);
    return { data: { success: true }, error: null };
  }),
};
