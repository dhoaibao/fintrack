import { Skeleton, useCopy } from '@fintrack/ui';
import { Outlet } from '@tanstack/react-router';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import { AuthenticatedSessionBoundary } from '../lib/session-query.js';
import { AUTH_COPY } from './copy.js';

export function RequireSession() {
  const { data: session, isPending } = authClient.useSession();
  const copy = useCopy(AUTH_COPY);

  if (isPending) {
    return (
      <main
        aria-label={copy.loadingSession}
        className="mx-auto flex min-h-screen w-full max-w-[1200px] flex-col gap-5 px-4 py-8 lg:px-0"
      >
        <Skeleton className="h-14 w-full rounded-card" />
        <Skeleton className="h-[340px] w-full rounded-card" />
      </main>
    );
  }

  if (!session?.user) {
    return <Redirect to="/sign-in" />;
  }

  return (
    <AuthenticatedSessionBoundary
      key={session.user.id}
      userId={session.user.id}
    >
      <Outlet />
    </AuthenticatedSessionBoundary>
  );
}
