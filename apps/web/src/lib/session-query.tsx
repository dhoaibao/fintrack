import { ToastProvider } from '@fintrack/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

const InjectedQueryClientContext = createContext<QueryClient | null>(null);

export function InjectedQueryClientProvider({
  client,
  children,
}: {
  client?: QueryClient;
  children: ReactNode;
}) {
  return (
    <InjectedQueryClientContext value={client ?? null}>
      {children}
    </InjectedQueryClientContext>
  );
}

/**
 * Isolates QueryClient state and authenticated toasts per user session.
 * Unmounting on sign-out or switching `key={userId}` drops all cached
 * workspace data, in-flight queries, and pending undo toasts.
 */
export function AuthenticatedSessionBoundary({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const injectedClient = useContext(InjectedQueryClientContext);
  const [sessionClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: injectedClient
          ? injectedClient.getDefaultOptions()
          : {
              queries: {
                retry: 1,
                refetchOnWindowFocus: false,
              },
            },
      }),
  );

  useEffect(() => {
    return () => {
      void sessionClient.cancelQueries();
      sessionClient.clear();
    };
  }, [sessionClient, userId]);

  return (
    <QueryClientProvider client={sessionClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
