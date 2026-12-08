/**
 * The page "Tài khoản": the phone tab of the account, with the workspaces, the
 * wallets, the settings, and the way out (ADR-084).
 */
import { Card, cn } from '@fintrack/ui';
import { ArrowLeft, Settings, Wallet } from 'lucide-react';
import { FEATURES } from '../lib/features.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
import { Avatar, useAccount, useSignOut } from '../shell/account-menu.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { useWorkspaceMenuItems } from '../shell/workspace-box.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { ACCOUNT_PAGE as COPY } from './copy.js';
import { SETTINGS_PATH } from './path.js';
import { FOCUS, LinkRow, ROW } from './rows.js';

const BUTTON_ROW = cn(
  ROW,
  'w-full cursor-pointer text-left hover:bg-surface-2 disabled:cursor-default disabled:text-text-muted disabled:hover:bg-transparent',
  FOCUS,
);
const ICON_BOX =
  'flex size-9 flex-none items-center justify-center rounded-icon bg-primary-soft text-primary [&_svg]:size-[17px]';

function Header({ phone }: { phone: boolean }) {
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useMediaQuery(NARROW_QUERY);
  if (phone) {
    return (
      <header className="flex min-h-11 items-center">
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {COPY.title}
        </h1>
      </header>
    );
  }
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-h1 text-text">{COPY.title}</h1>
      {narrow ? <AddTransactionButton /> : null}
    </header>
  );
}

/** The workspaces and "Tạo không gian mới", as the switcher holds them. */
function Workspaces() {
  const items = useWorkspaceMenuItems();
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="account-workspaces"
      className="flex flex-col gap-2"
    >
      <h2
        id="account-workspaces"
        className="px-1 text-overline text-text-muted uppercase"
      >
        {COPY.workspaces}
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
                <span aria-hidden="true" className={ICON_BOX}>
                  {item.icon}
                </span>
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
              <LinkRow to={WALLETS_PATH} icon={Wallet} title={COPY.wallets} />
            ) : null}
            <LinkRow to={SETTINGS_PATH} icon={Settings} title={COPY.settings} />
            <li>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                className={BUTTON_ROW}
              >
                <span aria-hidden="true" className={ICON_BOX}>
                  <ArrowLeft />
                </span>
                <span className="flex-1 text-body font-semibold">
                  {COPY.signOut}
                </span>
              </button>
            </li>
          </ul>
        </Card>
      </div>
    </section>
  );
}
