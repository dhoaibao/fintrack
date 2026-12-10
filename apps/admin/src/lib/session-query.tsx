import { ToastProvider } from '@fintrack/ui';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiRequestError } from './api.js';

/** The answers that end the use of the admin screens. */
export type Refusal = 401 | 403;

/**
 * The queries and toasts of one signed-in account, dropped with it. Any admin
 * request that answers 401 or 403 shows `refused` instead of the screens, so a
 * right taken away holds from the next request.
 */
export function AuthenticatedSessionBoundary({
  refused,
  children,
}: {
  refused: (refusal: Refusal) => ReactNode;
  children: ReactNode;
}) {
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [client] = useState(() => {
    const onError = (error: unknown) => {
      if (
        error instanceof ApiRequestError &&
        (error.status === 401 || error.status === 403)
      ) {
        setRefusal(error.status);
      }
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: {
        queries: {
          // Once more for a failure that can pass; never for a refusal.
          retry: (count, error) =>
            count < 1 &&
            !(error instanceof ApiRequestError && error.status < 500),
          refetchOnWindowFocus: false,
        },
      },
    });
  });

  useEffect(
    () => () => {
      void client.cancelQueries();
      client.clear();
    },
    [client],
  );

  if (refusal !== null) return refused(refusal);

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
