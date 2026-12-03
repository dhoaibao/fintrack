import { cn } from '@fintrack/ui';
import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { useAppliedTheme } from '../lib/theme.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useNotificationCenter } from '../notifications/bell.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import {
  AddTransactionProvider,
  useTransactionModal,
} from '../transactions/add-transaction-context.js';
import { CommandPalette, usePaletteShortcuts } from './command-palette.js';
import { BOTTOM_ITEMS, type NavItem } from './nav-items.js';
import { ShellContext } from './shell-context.js';
import { Sidebar } from './sidebar.js';
import { useLongPress } from './use-long-press.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

type AddHandlers = ReturnType<typeof useLongPress>;

export function AppShell() {
  return (
    <AddTransactionProvider>
      <AppShellContent />
    </AddTransactionProvider>
  );
}

function BarLink({ item, current }: { item: NavItem; current: boolean }) {
  const Icon = item.icon;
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
      {item.label}
    </Link>
  );
}

/** The navigation of a phone, with the add button raised in its middle. */
function BottomBar({
  section,
  addHandlers,
}: {
  section: string;
  addHandlers: AddHandlers;
}) {
  const link = (item: NavItem) => (
    <BarLink
      key={item.to}
      item={item}
      // Goals and debts share a tab on a phone.
      current={
        section === item.to ||
        (item.to === GOALS_PATH && section === DEBTS_PATH)
      }
    />
  );
  return (
    <nav
      aria-label="Điều hướng dưới"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center border-t border-border bg-surface px-2 pt-2 pb-7 md:hidden"
    >
      {BOTTOM_ITEMS.before.map(link)}
      <button
        type="button"
        aria-label="Thêm giao dịch"
        title="Bấm giữ để nhập nhanh"
        {...addHandlers}
        className={cn(
          '-mt-7.5 flex size-16 flex-none cursor-pointer touch-manipulation items-center justify-center rounded-fab border-4 border-bg bg-primary text-on-primary shadow-add select-none [-webkit-touch-callout:none] hover:brightness-[0.94] dark:hover:brightness-[1.08]',
          FOCUS,
        )}
      >
        <Plus aria-hidden="true" className="size-6" strokeWidth={2.4} />
      </button>
      {BOTTOM_ITEMS.after.map(link)}
    </nav>
  );
}

function AppShellContent() {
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
  // `/goals/` is still the list, so something has to follow the slash.
  const isUnder = (list: string) =>
    location.pathname.startsWith(`${list}/`) &&
    location.pathname.length > list.length + 1;
  // One goal of S05 (S-Goals-Mobile 02), or one debt of S06.
  const detailOf = [GOALS_PATH, DEBTS_PATH].find(isUnder);
  // On a phone, a settings screen has a header of its own and no bottom bar
  // (S-AI-Mobile.dc.html). The rule screen, a goal, and a debt do the same
  // (ADR-035, ADR-036, ADR-037).
  const subPage =
    path === AI_PROVIDERS_PATH ||
    path === NOTIFICATION_SETTINGS_PATH ||
    location.pathname === RECURRING_RULES_PATH ||
    detailOf !== undefined;
  // The sidebar has its own entry for the rule screen; a detail is of its list.
  const current = detailOf ?? location.pathname;
  const section =
    location.pathname === RECURRING_RULES_PATH ? '/transactions' : current;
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
          <ShellContext value={actions}>
            <Outlet />
          </ShellContext>
        </main>
      </div>

      {subPage ? null : (
        <BottomBar section={section} addHandlers={addButtonHandlers} />
      )}
    </div>
  );
}
