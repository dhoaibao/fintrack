import { LanguageProvider, ToastProvider } from '@fintrack/ui';
import type { QueryClient } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useAppLanguage } from './lib/language.js';
import { InjectedQueryClientProvider } from './lib/session-query.js';
import { createAppRouter, type AppRouter } from './routes.js';

function AppLanguage({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider language={useAppLanguage()}>{children}</LanguageProvider>
  );
}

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
      <AppLanguage>
        <ToastProvider>
          <RouterProvider router={router ?? defaultRouter} />
        </ToastProvider>
      </AppLanguage>
    </InjectedQueryClientProvider>
  );
}
