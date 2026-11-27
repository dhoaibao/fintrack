import { ToastProvider } from '@fintrack/ui';
import { RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { createAppRouter, type AppRouter } from './routes.js';

export function App({ router }: { router?: AppRouter }) {
  const [defaultRouter] = useState(() => router ?? createAppRouter());

  return (
    <ToastProvider>
      <RouterProvider router={router ?? defaultRouter} />
    </ToastProvider>
  );
}
