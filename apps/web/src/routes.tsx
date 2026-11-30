import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router';
import { AiProvidersPage } from './ai-providers/ai-providers-page.js';
import {
  AI_PROVIDERS_PATH,
  type AiProvidersSearch,
} from './ai-providers/path.js';
import { RequireSession } from './auth/require-session.js';
import { BudgetPage } from './budget/budget-page.js';
import { SignInPage } from './auth/sign-in-page.js';
import { SignUpPage } from './auth/sign-up-page.js';
import { VerifyEmailPage } from './auth/verify-email-page.js';
import { Redirect } from './lib/redirect.js';
import { ComingSoonPage } from './pages/coming-soon-page.js';
import { OverviewPage } from './pages/overview-page.js';
import { TransactionsPage } from './pages/transactions-page.js';
import { RECURRING_RULES_PATH } from './recurring/path.js';
import { RecurringRulesPage } from './recurring/recurring-rules-page.js';
import { AppShell } from './shell/app-shell.js';

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: () => <Redirect to="/" />,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  component: SignInPage,
});

const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-up',
  component: SignUpPage,
});

const verifyEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verify-email',
  component: VerifyEmailPage,
});

const authGuardRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth-guard',
  component: RequireSession,
});

const appShellRoute = createRoute({
  getParentRoute: () => authGuardRoute,
  id: 'app-shell',
  component: AppShell,
});

const overviewRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/',
  component: OverviewPage,
});

export interface TransactionsSearch {
  tx?: string;
}

const transactionsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/transactions',
  validateSearch: (search: Record<string, unknown>): TransactionsSearch => ({
    tx:
      typeof search.tx === 'string' && search.tx.length > 0
        ? search.tx
        : undefined,
  }),
  component: TransactionsPage,
});

const recurringRulesRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: RECURRING_RULES_PATH,
  component: RecurringRulesPage,
});

const aiProvidersRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: AI_PROVIDERS_PATH,
  validateSearch: (search: Record<string, unknown>): AiProvidersSearch => ({
    provider:
      typeof search.provider === 'string' && search.provider.length > 0
        ? search.provider
        : undefined,
  }),
  component: AiProvidersPage,
});

const budgetRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/budget',
  component: BudgetPage,
});

const goalsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/goals',
  component: () => <ComingSoonPage kind="goals" />,
});

const debtsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/debts',
  component: () => <ComingSoonPage kind="debts" />,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  signUpRoute,
  verifyEmailRoute,
  authGuardRoute.addChildren([
    appShellRoute.addChildren([
      overviewRoute,
      transactionsRoute,
      recurringRulesRoute,
      budgetRoute,
      goalsRoute,
      debtsRoute,
      aiProvidersRoute,
    ]),
  ]),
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
