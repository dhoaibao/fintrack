import { Skeleton, useCopy } from '@fintrack/ui';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { fetchUsers } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import { AuthenticatedSessionBoundary } from '../lib/session-query.js';
import { AdminHeader } from '../shell/admin-header.js';
import { LoadError } from '../shell/load-error.js';
import { AUTH_COPY } from './copy.js';
import { NotAdmin } from './not-admin.js';
import { useSignOut } from './use-sign-out.js';

function Loading() {
  const { loadingSession } = useCopy(AUTH_COPY);
  return (
    <main
      aria-label={loadingSession}
      className="mx-auto flex min-h-screen w-full max-w-300 flex-col gap-5 bg-bg px-8 py-8 max-md:px-4"
    >
      <Skeleton className="h-14 w-full rounded-card" />
      <Skeleton className="h-[340px] w-full rounded-card" />
    </main>
  );
}

/** The server no longer knows the session: drop it here too. */
function SessionEnded() {
  const { signOut } = useSignOut();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void signOut();
  }, [signOut]);

  return <Loading />;
}

/**
 * Shows the screens once an admin request has succeeded. The server decides who
 * is an admin; the session of the browser does not say.
 */
function AdminGate() {
  const access = useQuery({
    queryKey: ['access'],
    queryFn: ({ signal }) => fetchUsers({ filter: 'all' }, { signal }),
    staleTime: Infinity,
  });

  if (access.isPending) return <Loading />;

  return (
    <div className="min-h-screen bg-bg text-text">
      <AdminHeader />
      <main className="mx-auto w-full max-w-300 px-8 pt-6 pb-12 max-md:px-4">
        {access.isError ? (
          <LoadError onRetry={() => void access.refetch()} />
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}

export function RequireSession() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) return <Loading />;
  if (!session?.user) return <Redirect to="/sign-in" />;

  return (
    <AuthenticatedSessionBoundary
      key={session.user.id}
      refused={(refusal) => (refusal === 403 ? <NotAdmin /> : <SessionEnded />)}
    >
      <AdminGate />
    </AuthenticatedSessionBoundary>
  );
}
