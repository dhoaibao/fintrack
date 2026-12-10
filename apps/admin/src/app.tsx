import { RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { createAppRouter, type AppRouter } from './routes.js';

export function App({ router }: { router?: AppRouter }) {
  const [own] = useState(() => router ?? createAppRouter());

  return <RouterProvider router={own} />;
}
