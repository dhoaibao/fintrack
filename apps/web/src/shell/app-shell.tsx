import { cn } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Plus, Search, TrendingUp } from 'lucide-react';
import { useCallback, useState } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { authClient } from '../lib/auth-client.js';
import { isApplePlatform } from '../lib/platform.js';
import { BellButton, useNotificationCenter } from '../notifications/bell.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import {
  AddTransactionProvider,
  useTransactionModal,
} from '../transactions/add-transaction-context.js';
import { CommandPalette, usePaletteShortcuts } from './command-palette.js';
import { NAV_ITEMS } from './nav-items.js';
import { useLongPress } from './use-long-press.js';

function getInitials(
  name: string | undefined,
  email: string | undefined,
): string {
  const source = (name ?? '').trim();
  if (source.length > 0) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }
  return (email ?? 'FT').slice(0, 2).toUpperCase();
}

export function AppShell() {
  return (
    <AddTransactionProvider>
      <AppShellContent />
    </AddTransactionProvider>
  );
}

function AppShellContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const addButtonHandlers = useLongPress(
    () => openAddTransaction(),
    () => openQuickAdd(),
  );
  const [signingOut, setSigningOut] = useState(false);
  const [searching, setSearching] = useState(false);
  const openPalette = useCallback(() => setSearching(true), []);
  usePaletteShortcuts(openPalette);
  const notifications = useNotificationCenter();

  const user = session?.user;
  const initials = getInitials(user?.name, user?.email);
  const displayName = user?.name?.trim() || user?.email || 'Bạn';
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
    location.pathname === AI_PROVIDERS_PATH ||
    location.pathname === NOTIFICATION_SETTINGS_PATH ||
    location.pathname === RECURRING_RULES_PATH ||
    detailOf !== undefined;
  // The rule screen belongs to the transactions tab, and a detail to its list.
  const section =
    location.pathname === RECURRING_RULES_PATH
      ? '/transactions'
      : (detailOf ?? location.pathname);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await authClient.signOut();
    } finally {
      setSigningOut(false);
      await navigate({ to: '/sign-in', replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {searching ? (
        <CommandPalette onClose={() => setSearching(false)} />
      ) : null}
      {notifications.overlay}
      {/* Desktop top bar (>= 1024px): C-Shell.dc.html:18-27 */}
      <header className="hidden h-[76px] w-full lg:block">
        <div className="mx-auto flex h-full w-full max-w-[1200px] items-center gap-5 lg:px-4 xl:px-0">
          {/* Equal sides keep the tabs centered. */}
          <div className="flex flex-1 items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-sm bg-ink-900 text-card">
              <TrendingUp
                aria-hidden="true"
                className="size-4.5"
                strokeWidth={2.6}
              />
            </span>
            <span className="text-[19px] font-bold tracking-[-0.03em]">
              FinTrack
            </span>
          </div>

          <nav aria-label="Điều hướng" className="flex justify-center">
            <div className="flex gap-1 rounded-full bg-card p-[5px]">
              {NAV_ITEMS.map((item) => {
                const active = section === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-10 items-center rounded-full px-[18px] text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring',
                      active
                        ? 'bg-ink-900 text-card'
                        : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="flex flex-1 items-center justify-end gap-2">
            {/* C-Shell.dc.html:38 */}
            <button
              type="button"
              onClick={openPalette}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-card pr-2 pl-4 font-semibold whitespace-nowrap text-ink-500 outline-hidden hover:text-ink-900 focus-visible:shadow-button-ring"
            >
              <Search
                aria-hidden="true"
                className="size-4 text-ink-600"
                strokeWidth={2.2}
              />
              Tìm
              <kbd
                aria-hidden="true"
                className="inline-flex h-7 items-center rounded-full bg-ink-100 px-2 font-sans text-caption font-semibold"
              >
                {isApplePlatform() ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>
            <BellButton
              unread={notifications.unread}
              onClick={notifications.open}
            />
            <Link
              to={AI_PROVIDERS_PATH}
              aria-label="Cài đặt"
              title={displayName}
              className="flex size-11 items-center justify-center rounded-full bg-tint-peach-bg text-body-sm font-bold text-tint-peach-fg outline-hidden focus-visible:shadow-button-ring"
            >
              {initials}
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-secondary px-3 text-small font-semibold text-secondary-foreground whitespace-nowrap outline-hidden hover:bg-ink-300 focus-visible:shadow-button-ring disabled:opacity-40"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      {/* Mobile header (< 1024px): C-Shell.dc.html:72-75 */}
      <header
        className={cn(
          'flex items-center justify-between px-5 pt-5 pb-3 lg:hidden',
          subPage && 'hidden',
        )}
      >
        <div className="flex items-center gap-2.5">
          <Link
            to={AI_PROVIDERS_PATH}
            aria-label="Cài đặt"
            className="flex size-11 items-center justify-center rounded-full bg-tint-peach-bg text-small font-bold text-tint-peach-fg outline-hidden focus-visible:shadow-button-ring"
          >
            {initials}
          </Link>
          <div className="flex flex-col">
            <span className="text-caption font-semibold text-ink-600">
              Xin chào
            </span>
            <span className="text-legacy-body font-bold">{displayName}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BellButton
            unread={notifications.unread}
            onClick={notifications.open}
          />
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-secondary px-4 text-small font-semibold text-secondary-foreground whitespace-nowrap outline-hidden hover:bg-ink-300 focus-visible:shadow-button-ring disabled:opacity-40"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <main
        className={cn(
          'mx-auto w-full max-w-[1200px] px-4 pt-2 lg:pt-4 lg:pb-14 xl:px-0',
          subPage ? 'pb-8' : 'pb-32',
        )}
      >
        <Outlet />
      </main>

      {/* Mobile bottom fade & floating pill nav (< 1024px): C-Shell.dc.html:103-108 */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none fixed inset-x-0 bottom-0 z-30 h-32 bg-gradient-to-b from-transparent to-background lg:hidden',
          subPage && 'hidden',
        )}
      />
      <div
        className={cn(
          'fixed inset-x-4 bottom-6 z-40 flex items-center gap-2.5 lg:hidden',
          subPage && 'hidden',
        )}
      >
        <nav
          aria-label="Điều hướng dưới"
          className="flex h-16 flex-1 items-center gap-0.5 rounded-full bg-card p-1.5 shadow-nav"
        >
          {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
            const Icon = item.icon;
            // S05 and S06 share one tab on a phone.
            const active =
              section === item.to ||
              (item.to === GOALS_PATH && section === DEBTS_PATH);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-[52px] min-w-[44px] items-center justify-center gap-2 rounded-full outline-hidden focus-visible:shadow-button-ring',
                  active
                    ? 'flex-none bg-ink-900 pr-[18px] pl-4 text-card'
                    : 'flex-1 text-ink-500 hover:text-ink-900',
                )}
              >
                <Icon
                  aria-hidden="true"
                  className="size-[22px]"
                  strokeWidth={2}
                />
                {active ? (
                  <span className="text-body-sm font-bold">{item.label}</span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          aria-label="Thêm giao dịch"
          title="Bấm giữ để nhập nhanh"
          {...addButtonHandlers}
          className="flex size-16 flex-none cursor-pointer touch-manipulation select-none [-webkit-touch-callout:none] items-center justify-center rounded-full bg-brand-600 text-primary-foreground shadow-fab outline-hidden hover:bg-brand-700 focus-visible:shadow-button-ring active:bg-brand-800"
        >
          <Plus aria-hidden="true" className="size-6.5" strokeWidth={2.6} />
        </button>
      </div>
    </div>
  );
}
