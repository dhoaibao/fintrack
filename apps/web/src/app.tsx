import { ToastProvider } from '@fintrack/ui';
import type { QueryClient } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { InjectedQueryClientProvider } from './lib/session-query.js';
import { createAppRouter, type AppRouter } from './routes.js';

export function App({
  router,
  queryClient,
}: {
  router?: AppRouter;
  queryClient?: QueryClient;
}) {
  const [defaultRouter] = useState(() => router ?? createAppRouter());

  return (
    <InjectedQueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router ?? defaultRouter} />
      </ToastProvider>
    </InjectedQueryClientProvider>
  );
}
