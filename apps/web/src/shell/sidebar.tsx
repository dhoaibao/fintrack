import { cn, useCopy } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useId, useState } from 'react';
import { useMediaQuery, WIDE_QUERY } from '../lib/use-media-query.js';
import { BellButton } from '../notifications/bell.js';
import { AccountMenu, Avatar, useAccount } from './account-menu.js';
import { SHELL_COPY } from './copy.js';
import {
  dailyItems,
  PLAN_ITEMS,
  SETTINGS_ITEM,
  type NavItem,
} from './nav-items.js';
import { SearchField } from './search-field.js';
import { useShell } from './shell-context.js';
import { WorkspaceBox } from './workspace-box.js';

export const SIDEBAR_KEY = 'fintrack.sidebar';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';
const CHEVRON_BUTTON = `flex size-7 flex-none cursor-pointer items-center justify-center rounded-icon-sm text-text-muted hover:bg-surface-2 ${FOCUS}`;

/** Whether the person folded the sidebar away, as this device remembers it. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_KEY) === 'collapsed';
    } catch {
      return false;
    }
  });
  return [
    collapsed,
    (next: boolean) => {
      setCollapsed(next);
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'open');
      } catch {
        // Then the choice lasts until the page closes.
      }
    },
  ] as const;
}

function Logo() {
  // The app icon, W1 (ADR-043).
  return (
    <img
      src="/favicon.svg"
      alt=""
      width={32}
      height={32}
      className="flex-none"
    />
  );
}

function NavLink({
  item,
  current,
  rail,
}: {
  item: NavItem;
  current: boolean;
  rail?: boolean;
}) {
  const Icon = item.icon;
  const label = useCopy(SHELL_COPY).nav[item.name];
  return (
    <Link
      to={item.to}
      // The shell says what is current: a rule or a debt is under another path.
      activeOptions={{ exact: true }}
      aria-current={current ? 'page' : undefined}
      aria-label={rail ? label : undefined}
      title={rail ? label : undefined}
      className={cn(
        'relative flex flex-none items-center rounded-control text-body',
        FOCUS,
        rail ? 'h-10 w-11 justify-center' : 'h-9.5 gap-3 px-2.5',
        current
          ? 'bg-primary-soft font-semibold text-primary'
          : 'text-text-2 hover:bg-surface-2',
      )}
    >
      {current && !rail ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 -left-3 w-[3px] rounded-r-[3px] bg-primary"
        />
      ) : null}
      <Icon
        aria-hidden="true"
        className={rail ? 'size-[19px] flex-none' : 'size-4.5 flex-none'}
        strokeWidth={2}
      />
      {rail ? null : <span className="truncate">{label}</span>}
    </Link>
  );
}

function NavGroup({
  title,
  items,
  current,
}: {
  title: string;
  items: readonly NavItem[];
  current: string;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-0.5">
      <span
        id={id}
        className="px-3 pt-4.5 pb-1.5 text-overline text-text-muted uppercase"
      >
        {title}
      </span>
      {items.map((item) => (
        <NavLink key={item.to} item={item} current={current === item.to} />
      ))}
    </div>
  );
}

/** Search and the bell, above the entries and outside their landmark. */
function SideTools() {
  const shell = useShell();
  return (
    <div className="flex flex-none items-center gap-2 pt-3">
      <SearchField className="h-9 w-auto min-w-0 flex-1" />
      <BellButton
        look="sidebar"
        unread={shell.unread}
        onClick={shell.openNotifications}
      />
    </div>
  );
}

function RailTools() {
  const shell = useShell();
  const { search } = useCopy(SHELL_COPY);
  return (
    <>
      <button
        type="button"
        aria-label={search}
        title={search}
        onClick={shell.openSearch}
        className={cn(
          'flex h-10 w-11 flex-none cursor-pointer items-center justify-center rounded-control text-text-2 hover:bg-surface-2',
          FOCUS,
        )}
      >
        <Search aria-hidden="true" className="size-[19px]" strokeWidth={2} />
      </button>
      <BellButton
        look="rail"
        unread={shell.unread}
        onClick={shell.openNotifications}
      />
      <span aria-hidden="true" className="my-1 h-px w-8 flex-none bg-border" />
    </>
  );
}

function FullSidebar({
  current,
  onCollapse,
}: {
  current: string;
  onCollapse: () => void;
}) {
  const { name, email, initials } = useAccount();
  const copy = useCopy(SHELL_COPY);
  return (
    <>
      <div className="flex flex-none items-center gap-2.5 px-2.5 pt-0.5 pb-3">
        <Logo />
        <span className="flex-1 text-[16px] leading-[23px] font-bold tracking-[-0.02em]">
          FinTrack
        </span>
        <button
          type="button"
          aria-label={copy.collapse}
          onClick={onCollapse}
          className={CHEVRON_BUTTON}
        >
          <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2} />
        </button>
      </div>
      <WorkspaceBox />
      <SideTools />
      {/* Cài đặt stands at the foot and still in the landmark, which holds
          every entry (ADR-084). */}
      <nav
        aria-label={copy.navigation}
        className="flex flex-1 flex-col gap-0.5"
      >
        <div className="flex flex-col gap-0.5 pt-4.5">
          {dailyItems().map((item) => (
            <NavLink key={item.to} item={item} current={current === item.to} />
          ))}
        </div>
        <NavGroup title={copy.nav.plan} items={PLAN_ITEMS} current={current} />
        <div className="min-h-6 flex-1" />
        <div className="flex flex-col border-t border-border pt-3">
          <NavLink
            item={SETTINGS_ITEM}
            current={current === SETTINGS_ITEM.to}
          />
        </div>
      </nav>
      <div className="flex flex-none flex-col pt-2">
        <AccountMenu
          trigger={
            <button
              type="button"
              aria-label={copy.accountMenu.label}
              className={cn(
                'flex w-full cursor-pointer items-center gap-2.5 rounded-[12px] border border-border p-2 text-left hover:bg-surface-2',
                FOCUS,
              )}
            >
              <Avatar initials={initials} size="sm" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-small font-semibold text-text">
                  {name}
                </span>
                <span className="truncate text-caption font-medium text-text-muted">
                  {email}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 flex-none text-text-muted"
                strokeWidth={2}
              />
            </button>
          }
        />
      </div>
    </>
  );
}

function Rail({
  current,
  onExpand,
}: {
  current: string;
  /** Only where the sidebar has room to stand open. */
  onExpand?: () => void;
}) {
  const { initials } = useAccount();
  const copy = useCopy(SHELL_COPY);
  return (
    <>
      <span className="mb-2 flex flex-none">
        <Logo />
      </span>
      {onExpand ? (
        <button
          type="button"
          aria-label={copy.expand}
          onClick={onExpand}
          className={CHEVRON_BUTTON}
        >
          <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2} />
        </button>
      ) : null}
      <RailTools />
      <nav
        aria-label={copy.navigation}
        className="flex flex-1 flex-col items-center gap-1.5"
      >
        {dailyItems().map((item) => (
          <NavLink
            key={item.to}
            item={item}
            current={current === item.to}
            rail
          />
        ))}
        <span aria-hidden="true" className="my-1 h-px w-8 bg-border" />
        {PLAN_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            item={item}
            current={current === item.to}
            rail
          />
        ))}
        <div className="min-h-6 flex-1" />
        <NavLink
          item={SETTINGS_ITEM}
          current={current === SETTINGS_ITEM.to}
          rail
        />
      </nav>
      <AccountMenu
        trigger={
          <button
            type="button"
            aria-label={copy.accountMenu.label}
            className={cn(
              'flex size-11 flex-none cursor-pointer items-center justify-center rounded-full',
              FOCUS,
            )}
          >
            <Avatar initials={initials} size="sm" />
          </button>
        }
      />
    </>
  );
}

/**
 * The side of the shell from 768px: open from 1280px unless folded away, and a
 * rail of icons below that (ADR-047). A phone has none.
 */
export function Sidebar({ current }: { current: string }) {
  const wide = useMediaQuery(WIDE_QUERY);
  const [collapsed, setCollapsed] = useCollapsed();
  const full = wide && !collapsed;

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-dvh flex-none flex-col overflow-y-auto border-r border-border bg-surface text-text',
        full
          ? 'w-62 gap-0.5 px-3 pt-4.5 pb-4'
          : 'w-18 items-center gap-1.5 py-4.5',
      )}
    >
      {full ? (
        <FullSidebar current={current} onCollapse={() => setCollapsed(true)} />
      ) : (
        <Rail
          current={current}
          onExpand={wide ? () => setCollapsed(false) : undefined}
        />
      )}
    </aside>
  );
}
