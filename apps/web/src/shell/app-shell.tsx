import { cn, ToastProvider, useCopy } from '@fintrack/ui';
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { useAppliedTheme } from '../lib/theme.js';
import { useWorkspaceSwitchCount } from '../lib/workspace.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useNotificationCenter } from '../notifications/bell.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { ACCOUNT_PATH, SETTINGS_PATH } from '../settings/path.js';
import { WALLETS_PATH } from '../wallets/path.js';
import {
  AddTransactionProvider,
  useTransactionModal,
} from '../transactions/add-transaction-context.js';
import { CommandPalette, usePaletteShortcuts } from './command-palette.js';
import { SHELL_COPY } from './copy.js';
import {
  ACCOUNT_TAB,
  BOTTOM_BEFORE,
  PLAN_TAB,
  planOf,
  type NavItem,
  type PlanPath,
} from './nav-items.js';
import { ShellContext } from './shell-context.js';
import { Sidebar } from './sidebar.js';
import { useLongPress } from './use-long-press.js';
import { WorkspaceCreateProvider } from './workspace-create.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

type AddHandlers = ReturnType<typeof useLongPress>;

/**
 * Where a switch of workspace leaves the user: the same screen, except a goal
 * or a debt of the former one goes to its list, and a picked transaction or
 * provider is dropped. Null when the place is fine as it is.
 */
export function placeAfterSwitch(
  pathname: string,
  search: Record<string, unknown>,
): { to: string; search: Record<string, unknown> } | null {
  const path = pathname.replace(/(?<=.)\/$/, '');
  const list = [GOALS_PATH, DEBTS_PATH].find((each) =>
    path.startsWith(`${each}/`),
  );
  if (list) return { to: list, search: {} };
  const picked = ['tx', 'provider'];
  // A route's search may hold a picked key as undefined, which is no pick.
  if (!picked.some((key) => search[key] !== undefined)) return null;
  return {
    to: path,
    search: Object.fromEntries(
      Object.entries(search).filter(([key]) => !picked.includes(key)),
    ),
  };
}

export function AppShell() {
  const switchCount = useWorkspaceSwitchCount();
  const location = useLocation();
  const navigate = useNavigate();
  const [settled, setSettled] = useState(switchCount);
  // "Kế hoạch" returns to the plan screen last opened in this session. It
  // lives here, above what a switch of workspace remounts (ADR-084).
  const [lastPlan, setLastPlan] = useState<PlanPath>('/budget');
  const plan = planOf(location.pathname.replace(/(?<=.)\/$/, ''));
  if (plan !== null && plan !== lastPlan) setLastPlan(plan);
  const place =
    settled === switchCount
      ? null
      : placeAfterSwitch(
          location.pathname,
          location.search as Record<string, unknown>,
        );
  // Already in a place of the new workspace: nothing to wait for.
  if (settled !== switchCount && place === null) setSettled(switchCount);

  // A string, so that the place of each render is one value.
  const placeKey = place === null ? null : JSON.stringify(place);
  useEffect(() => {
    if (placeKey === null) return;
    const next = JSON.parse(placeKey) as NonNullable<typeof place>;
    void navigate({ to: next.to, search: next.search, replace: true });
  }, [navigate, placeKey]);

  return (
    <WorkspaceCreateProvider>
      {/* A switch remounts what belongs to the former workspace: forms, quick
          add, the palette, the notifications, the screen, and toasts whose
          undo would write to it (ADR-082). Nothing shows until the place is
          one of the new workspace. */}
      {settled === switchCount ? (
        <ToastProvider key={switchCount}>
          <AddTransactionProvider>
            <AppShellContent lastPlan={lastPlan} />
          </AddTransactionProvider>
        </ToastProvider>
      ) : null}
    </WorkspaceCreateProvider>
  );
}

function BarLink({ item, current }: { item: NavItem; current: boolean }) {
  const Icon = item.icon;
  const { nav } = useCopy(SHELL_COPY);
  return (
    <Link
      to={item.to}
      activeOptions={{ exact: true }}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-control text-overline tracking-normal',
        FOCUS,
        current ? 'text-primary' : 'text-text-muted',
      )}
    >
      <Icon aria-hidden="true" className="size-5.5" strokeWidth={2} />
      {nav[item.name]}
    </Link>
  );
}

/** The tab of a phone that a path marks (ADR-084). */
function tabOf(path: string): string {
  if (path === RECURRING_RULES_PATH) return '/transactions';
  if (planOf(path) !== null) return 'plan';
  if (
    path === ACCOUNT_PATH ||
    path === WALLETS_PATH ||
    path === SETTINGS_PATH ||
    path.startsWith(`${SETTINGS_PATH}/`)
  ) {
    return ACCOUNT_PATH;
  }
  return path;
}

/** The navigation of a phone, with the add button raised in its middle. */
function BottomBar({
  tab,
  lastPlan,
  addHandlers,
}: {
  tab: string;
  lastPlan: PlanPath;
  addHandlers: AddHandlers;
}) {
  const copy = useCopy(SHELL_COPY);
  const link = (item: NavItem) => (
    <BarLink key={item.to} item={item} current={tab === item.to} />
  );
  return (
    <nav
      aria-label={copy.bottomNavigation}
      className="fixed inset-x-0 bottom-0 z-40 flex items-center border-t border-border bg-surface px-2 pt-2 pb-7 md:hidden"
    >
      {BOTTOM_BEFORE.map(link)}
      <button
        type="button"
        aria-label={copy.addTransaction}
        title={copy.holdToQuickAdd}
        {...addHandlers}
        className={cn(
          '-mt-7.5 flex size-16 flex-none cursor-pointer touch-manipulation items-center justify-center rounded-fab border-4 border-bg bg-primary text-on-primary shadow-add select-none [-webkit-touch-callout:none] hover:brightness-[0.94] dark:hover:brightness-[1.08]',
          FOCUS,
        )}
      >
        <Plus aria-hidden="true" className="size-6" strokeWidth={2.4} />
      </button>
      <BarLink item={{ ...PLAN_TAB, to: lastPlan }} current={tab === 'plan'} />
      {link(ACCOUNT_TAB)}
    </nav>
  );
}

function AppShellContent({ lastPlan }: { lastPlan: PlanPath }) {
  const location = useLocation();
  const phone = useMediaQuery(PHONE_QUERY);
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const addButtonHandlers = useLongPress(
    () => openAddTransaction(),
    () => openQuickAdd(),
  );
  const [searching, setSearching] = useState(false);
  const openPalette = useCallback(() => setSearching(true), []);
  usePaletteShortcuts(openPalette);
  const notifications = useNotificationCenter();
  useAppliedTheme();

  // A trailing slash names the same screen.
  const path = location.pathname.replace(/(?<=.)\/$/, '');
  // One goal of S05 (S-Goals-Mobile 02), or one debt of S06.
  const detailOf = [GOALS_PATH, DEBTS_PATH].find((list) =>
    path.startsWith(`${list}/`),
  );
  const inSettings =
    path === SETTINGS_PATH || path.startsWith(`${SETTINGS_PATH}/`);
  // On a phone, a settings screen has a header of its own and no bottom bar
  // (S-AI-Mobile.dc.html). A goal, a debt, and the wallets do the same
  // (ADR-036, ADR-037, ADR-065); the rule screen and "Tài khoản" keep the bar
  // (ADR-084).
  const subPage = inSettings || path === WALLETS_PATH || detailOf !== undefined;
  // The one entry each screen marks (ADR-084): the rules are of the
  // transactions, a detail of its list, and every setting of "Cài đặt".
  const current =
    path === RECURRING_RULES_PATH
      ? '/transactions'
      : inSettings
        ? SETTINGS_PATH
        : (detailOf ?? path);
  const actions = useMemo(
    () => ({
      openSearch: openPalette,
      openNotifications: notifications.open,
      unread: notifications.unread,
    }),
    [openPalette, notifications.open, notifications.unread],
  );

  return (
    <div className="min-h-screen bg-bg text-text md:flex">
      {searching ? (
        <CommandPalette onClose={() => setSearching(false)} />
      ) : null}
      {notifications.overlay}
      {/* The side holds search and the bell from 768px (ADR-084). */}
      <ShellContext value={actions}>
        {phone ? null : <Sidebar current={current} />}

        <div className="min-w-0 md:flex-1">
          {/* A screen pads itself on a phone, where a band of it may reach the
              edges. */}
          <main
            className={cn(
              'mx-auto w-full max-w-[1200px] md:px-8 md:pt-7 md:pb-12',
              subPage ? 'pb-8' : 'pb-32',
            )}
          >
            <Outlet />
          </main>
        </div>
      </ShellContext>

      {subPage ? null : (
        <BottomBar
          tab={tabOf(path)}
          lastPlan={lastPlan}
          addHandlers={addButtonHandlers}
        />
      )}
    </div>
  );
}
