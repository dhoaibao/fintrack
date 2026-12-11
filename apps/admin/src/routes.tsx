import { LanguageProvider } from '@fintrack/ui';
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router';
import { RequireSession } from './auth/require-session.js';
import { SignInPage } from './auth/sign-in-page.js';
import { useAdminLanguage } from './lib/language.js';
import { Redirect } from './lib/redirect.js';
import { useAppliedTheme } from './lib/theme.js';
import { validateListSearch } from './users/list-search.js';
import { UserPage } from './users/user-page.js';
import { UsersPage } from './users/users-page.js';

function Root() {
  useAppliedTheme();
  return (
    <LanguageProvider language={useAdminLanguage()}>
      <Outlet />
    </LanguageProvider>
  );
}

const rootRoute = createRootRoute({
  component: Root,
  notFoundComponent: () => <Redirect to="/" />,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  component: SignInPage,
});

const guardRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'admin',
  component: RequireSession,
});

const usersRoute = createRoute({
  getParentRoute: () => guardRoute,
  path: '/',
  validateSearch: validateListSearch,
  component: UsersPage,
});

// It keeps the search of the list, so that the way back keeps it too.
const userRoute = createRoute({
  getParentRoute: () => guardRoute,
  path: '/users/$userId',
  validateSearch: validateListSearch,
  component: UserPage,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  guardRoute.addChildren([usersRoute, userRoute]),
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history: history ?? createBrowserHistory(),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
