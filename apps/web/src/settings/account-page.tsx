/**
 * The page "Tài khoản": the phone tab of the account, with the workspaces, the
 * wallets, the settings, and the way out (ADR-084).
 */
import { Card, cn, useCopy } from '@fintrack/ui';
import { ArrowLeft, Check, Settings, Wallet } from 'lucide-react';
import { FEATURES } from '../lib/features.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
import { Avatar, useAccount, useSignOut } from '../shell/account-menu.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { useWorkspaceMenuItems } from '../shell/workspace-box.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { ACCOUNT_PAGE } from './copy.js';
import { SETTINGS_PATH } from './path.js';
import { FOCUS, LinkRow, ROW } from './rows.js';

const BUTTON_ROW = cn(
  ROW,
  'w-full cursor-pointer text-left hover:bg-surface-2 disabled:cursor-default disabled:text-text-muted disabled:hover:bg-transparent',
  FOCUS,
);
const ICON_BOX =
  'flex size-9 flex-none items-center justify-center rounded-icon [&_svg]:size-[17px]';
const PRIMARY_BOX = cn(ICON_BOX, 'bg-primary-soft text-primary');

function Header({ phone }: { phone: boolean }) {
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useMediaQuery(NARROW_QUERY);
  const copy = useCopy(ACCOUNT_PAGE);
  if (phone) {
    return (
      <header className="flex min-h-11 items-center">
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {copy.title}
        </h1>
      </header>
    );
  }
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-h1 text-text">{copy.title}</h1>
      {narrow ? <AddTransactionButton /> : null}
    </header>
  );
}

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '';
}

/** The workspaces and "Tạo không gian mới", as the switcher holds them. */
function Workspaces() {
  const items = useWorkspaceMenuItems();
  const { workspaces, workspaceId } = useActiveWorkspace();
  const copy = useCopy(ACCOUNT_PAGE);
  if (items.length === 0) return null;

  // The menu's blank spacer would be an empty tinted box here: a workspace
  // that is not current shows its initial on a neutral box instead.
  const boxOf = (key: string) => {
    if (key === `workspace:${workspaceId}`) {
      return (
        <span aria-hidden="true" className={PRIMARY_BOX}>
          <Check />
        </span>
      );
    }
    const other = workspaces.find((each) => key === `workspace:${each.id}`);
    if (other) {
      return (
        <span
          aria-hidden="true"
          className={cn(
            ICON_BOX,
            'bg-surface-2 text-small font-bold text-text-2',
          )}
        >
          {initialOf(other.name)}
        </span>
      );
    }
    return null;
  };
  return (
    <section
      aria-labelledby="account-workspaces"
      className="flex flex-col gap-2"
    >
      <h2
        id="account-workspaces"
        className="px-1 text-overline text-text-muted uppercase"
      >
        {copy.workspaces}
      </h2>
      <Card padding="none" className="overflow-hidden">
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                disabled={item.disabled}
                onClick={item.onSelect}
                className={BUTTON_ROW}
              >
                {boxOf(item.key) ?? (
                  <span aria-hidden="true" className={PRIMARY_BOX}>
                    {item.icon}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-body font-semibold">
                  {item.label}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export function AccountPage() {
  const phone = useMediaQuery(PHONE_QUERY);
  const { name, email, initials } = useAccount();
  const { signingOut, signOut } = useSignOut();
  const copy = useCopy(ACCOUNT_PAGE);

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 max-md:pb-8 md:gap-6">
      <Header phone={phone} />
      <div className="flex flex-col gap-4 md:max-w-180">
        <Card className="flex items-center gap-3">
          <Avatar initials={initials} size="lg" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body font-semibold text-text">
              {name}
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {email}
            </span>
          </span>
        </Card>
        <Workspaces />
        <Card padding="none" className="overflow-hidden">
          <ul className="flex flex-col divide-y divide-border">
            {FEATURES.walletManagement ? (
              <LinkRow to={WALLETS_PATH} icon={Wallet} title={copy.wallets} />
            ) : null}
            <LinkRow to={SETTINGS_PATH} icon={Settings} title={copy.settings} />
            <li>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                className={BUTTON_ROW}
              >
                <span aria-hidden="true" className={PRIMARY_BOX}>
                  <ArrowLeft />
                </span>
                <span className="flex-1 text-body font-semibold">
                  {copy.signOut}
                </span>
              </button>
            </li>
          </ul>
        </Card>
      </div>
    </section>
  );
}
