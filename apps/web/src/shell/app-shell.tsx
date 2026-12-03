import { Button, RedesignScope, cn } from '@fintrack/ui';
import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { Plus, Search } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { isApplePlatform } from '../lib/platform.js';
import { useAppliedTheme } from '../lib/theme.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { BellButton, useNotificationCenter } from '../notifications/bell.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import {
  AddTransactionProvider,
  useTransactionModal,
} from '../transactions/add-transaction-context.js';
import { AccountMenu, Avatar, useAccount } from './account-menu.js';
import { CommandPalette, usePaletteShortcuts } from './command-palette.js';
import { BOTTOM_ITEMS, type NavItem } from './nav-items.js';
import { ShellContext } from './shell-context.js';
import { Sidebar } from './sidebar.js';
import { useLongPress } from './use-long-press.js';

/** The screens that are redesigned: they draw their own header (ADR-048). */
const REDESIGNED: readonly string[] = [
  '/',
  '/transactions',
  '/transactions/recurring',
  '/budget',
  GOALS_PATH,
  DEBTS_PATH,
  AI_PROVIDERS_PATH,
  NOTIFICATION_SETTINGS_PATH,
];

/** Where the phone bar gives way to the sidebar, and old screens to wide ones. */
const BELOW_OLD_DESKTOP = '(max-width: 1023px)';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

type AddHandlers = ReturnType<typeof useLongPress>;

export function AppShell() {
  return (
    <AddTransactionProvider>
      <AppShellContent />
    </AddTransactionProvider>
  );
}

/**
 * Search and the bell, and on a phone the account, until each screen draws its
 * own header (ADR-047).
 */
function ShellHeader({
  subPage,
  unread,
  onSearch,
  onBell,
  addHandlers,
}: {
  subPage: boolean;
  unread: number;
  onSearch: () => void;
  onBell: () => void;
  addHandlers: AddHandlers;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  const narrow = useMediaQuery(BELOW_OLD_DESKTOP);
  const { initials } = useAccount();

  if (phone) {
    // A sub-page has a header of its own.
    if (subPage) return null;
    return (
      <header className="flex items-center justify-between gap-3 px-4 pt-5 pb-2">
        <AccountMenu
          trigger={
            <button
              type="button"
              aria-label="Tài khoản"
              className={cn(
                'flex size-11 cursor-pointer items-center justify-center rounded-full',
                FOCUS,
              )}
            >
              {/* White as on the overview band, to stand out on the ground. */}
              <Avatar
                initials={initials}
                size="lg"
                className="border border-border bg-surface text-primary-hover"
              />
            </button>
          }
        />
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label="Tìm kiếm"
            onClick={onSearch}
            className="[&_svg]:size-[17px]"
          >
            <Search aria-hidden="true" strokeWidth={2} />
          </Button>
          <BellButton unread={unread} onClick={onBell} />
        </div>
      </header>
    );
  }

  return (
    <header className="mx-auto flex w-full max-w-[1200px] justify-end gap-2 px-8 pt-4">
      <button
        type="button"
        onClick={onSearch}
        className={cn(
          'flex h-9.5 w-50 cursor-text items-center gap-2 rounded-control border border-border bg-surface pr-2 pl-3 text-small text-text-muted',
          FOCUS,
        )}
      >
        <Search aria-hidden="true" className="size-4" strokeWidth={2} />
        <span className="flex-1 text-left">Tìm kiếm</span>
        <kbd
          aria-hidden="true"
          className="inline-flex h-5.5 items-center rounded-kbd bg-surface-2 px-1.5 font-sans text-overline tracking-normal"
        >
          {isApplePlatform() ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <BellButton unread={unread} onClick={onBell} />
      {/* Old screens have no add button of their own below 1024px. */}
      {narrow && !subPage ? (
        <Button
          title="Bấm giữ để nhập nhanh"
          {...addHandlers}
          className="touch-manipulation select-none [-webkit-touch-callout:none]"
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Thêm giao dịch
        </Button>
      ) : null}
    </header>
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
          '-mt-7.5 flex size-16 flex-none cursor-pointer touch-manipulation items-center justify-center rounded-fab border-4 border-background bg-primary text-on-primary shadow-add select-none [-webkit-touch-callout:none] hover:brightness-[0.94] dark:border-bg dark:hover:brightness-[1.08]',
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
  // One goal or one debt is of its list.
  const redesigned = REDESIGNED.includes(path) || detailOf !== undefined;
  const actions = useMemo(
    () => ({
      openSearch: openPalette,
      openNotifications: notifications.open,
      unread: notifications.unread,
    }),
    [openPalette, notifications.open, notifications.unread],
  );

  return (
    // A screen keeps the ground it was drawn on until its part (ADR-047).
    <div
      className={cn(
        'min-h-screen md:flex',
        redesigned
          ? 'bg-bg text-text'
          : 'bg-background text-foreground dark:bg-bg',
      )}
    >
      {searching ? (
        <CommandPalette onClose={() => setSearching(false)} />
      ) : null}
      {notifications.overlay}
      {phone ? null : (
        <RedesignScope>
          <Sidebar current={current} />
        </RedesignScope>
      )}

      <div className="min-w-0 md:flex-1">
        {redesigned ? null : (
          <RedesignScope>
            <ShellHeader
              subPage={subPage}
              unread={notifications.unread}
              onSearch={openPalette}
              onBell={notifications.open}
              addHandlers={addButtonHandlers}
            />
          </RedesignScope>
        )}
        <main
          className={cn(
            'mx-auto w-full max-w-[1200px] md:px-8',
            // A redesigned screen pads itself on a phone, where a band of it
            // may reach the edges.
            redesigned ? 'md:pt-7 md:pb-12' : 'px-4 pt-2 md:pb-14 lg:pt-4',
            subPage ? 'pb-8' : 'pb-32',
          )}
        >
          <ShellContext value={actions}>
            <Outlet />
          </ShellContext>
        </main>
      </div>

      {subPage ? null : (
        <RedesignScope>
          <BottomBar section={section} addHandlers={addButtonHandlers} />
        </RedesignScope>
      )}
    </div>
  );
}
