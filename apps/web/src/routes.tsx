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
import { DebtDetailPage } from './debts/debt-detail-page.js';
import { DebtsPage } from './debts/debts-page.js';
import { DEBT_DETAIL_PATH, DEBTS_PATH } from './debts/path.js';
import { GoalDetailPage } from './goals/goal-detail-page.js';
import { GoalsPage } from './goals/goals-page.js';
import { GOAL_DETAIL_PATH, GOALS_PATH } from './goals/path.js';
import { SignUpPage } from './auth/sign-up-page.js';
import { VerifyEmailPage } from './auth/verify-email-page.js';
import { ForgotPasswordPage } from './auth/forgot-password-page.js';
import { ResetPasswordPage } from './auth/reset-password-page.js';
import { Redirect } from './lib/redirect.js';
import { NOTIFICATION_SETTINGS_PATH } from './notifications/path.js';
import { NotificationSettingsPage } from './notifications/settings-page.js';
import { OverviewPage } from './pages/overview-page.js';
import { TransactionsPage } from './pages/transactions-page.js';
import { RECURRING_RULES_PATH } from './recurring/path.js';
import { RecurringRulesPage } from './recurring/recurring-rules-page.js';
import { AccountPage } from './settings/account-page.js';
import { ACCOUNT_PATH, SETTINGS_PATH } from './settings/path.js';
import { SettingsPage } from './settings/settings-page.js';
import { AppShell } from './shell/app-shell.js';
import { WALLETS_PATH } from './wallets/path.js';
import { WalletsPage } from './wallets/wallets-page.js';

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

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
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

const settingsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: SETTINGS_PATH,
  component: SettingsPage,
});

const accountRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: ACCOUNT_PATH,
  component: AccountPage,
});

const notificationSettingsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: NOTIFICATION_SETTINGS_PATH,
  component: NotificationSettingsPage,
});

const budgetRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: '/budget',
  component: BudgetPage,
});

const walletsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: WALLETS_PATH,
  component: WalletsPage,
});

const goalsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: GOALS_PATH,
  component: GoalsPage,
});

const goalDetailRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: GOAL_DETAIL_PATH,
  component: GoalDetailPage,
});

const debtsRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: DEBTS_PATH,
  component: DebtsPage,
});

const debtDetailRoute = createRoute({
  getParentRoute: () => appShellRoute,
  path: DEBT_DETAIL_PATH,
  component: DebtDetailPage,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  signUpRoute,
  verifyEmailRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  authGuardRoute.addChildren([
    appShellRoute.addChildren([
      overviewRoute,
      transactionsRoute,
      recurringRulesRoute,
      walletsRoute,
      budgetRoute,
      goalsRoute,
      goalDetailRoute,
      debtsRoute,
      debtDetailRoute,
      accountRoute,
      settingsRoute,
      aiProvidersRoute,
      notificationSettingsRoute,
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
