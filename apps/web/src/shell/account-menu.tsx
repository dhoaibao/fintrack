import { Menu, SegmentedControl, cn, type MenuItem } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft, SlidersHorizontal, Wallet } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { authClient } from '../lib/auth-client.js';
import { FEATURES } from '../lib/features.js';
import { useTheme, type ThemeChoice } from '../lib/theme.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { SETTINGS_PATH } from '../settings/path.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { useWorkspaceMenuItems } from './workspace-box.js';

/** The theme choices, as the account menu and the page "Cài đặt" offer them. */
export const THEME_OPTIONS = [
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
  { value: 'system', label: 'Hệ thống' },
];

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

/** Who is signed in, as the shell writes it. */
export function useAccount() {
  const user = authClient.useSession().data?.user;
  return {
    name: user?.name?.trim() || user?.email || 'Bạn',
    email: user?.email ?? '',
    initials: getInitials(user?.name, user?.email),
  };
}

const AVATAR_SIZES = {
  sm: 'size-8 text-caption leading-[17px]',
  md: 'size-9 text-body',
  lg: 'size-10 text-small leading-[19px]',
};

export function Avatar({
  initials,
  size,
  className,
}: {
  initials: string;
  size: keyof typeof AVATAR_SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex flex-none items-center justify-center rounded-full bg-primary-soft font-bold text-primary',
        AVATAR_SIZES[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** The menu of the account, opened by the user block or an avatar (FND-09). */
export function AccountMenu({ trigger }: { trigger: ReactElement }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { name, email, initials } = useAccount();
  const { choice, choose } = useTheme();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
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

  // The switcher of every width: the rail and a phone have no workspace box.
  const workspaceItems = useWorkspaceMenuItems();

  // From 768px the sidebar and the rail have Ví; a phone keeps this way to it
  // until its own page of the account (navigation program, D2).
  const phone = useMediaQuery(PHONE_QUERY);
  const wallets: MenuItem[] =
    FEATURES.walletManagement && phone
      ? [
          {
            key: 'wallets',
            label: 'Quản lý ví',
            icon: <Wallet />,
            onSelect: () => void navigate({ to: WALLETS_PATH }),
          },
        ]
      : [];

  return (
    <Menu
      trigger={trigger}
      label="Tài khoản"
      // Its triggers stand at the start of the shell.
      align="start"
      header={
        <div className="flex items-center gap-2.5">
          <Avatar initials={initials} size="md" />
          <span className="flex min-w-0 flex-col text-left">
            <span className="truncate text-body font-semibold text-text">
              {name}
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {email}
            </span>
          </span>
        </div>
      }
      items={[
        ...workspaceItems,
        ...wallets.map((item) => ({
          ...item,
          separatorBefore: workspaceItems.length > 0,
        })),
        {
          key: 'settings',
          label: 'Cài đặt',
          icon: <SlidersHorizontal />,
          separatorBefore: workspaceItems.length > 0 && wallets.length === 0,
          onSelect: () => void navigate({ to: SETTINGS_PATH }),
        },
        {
          key: 'sign-out',
          label: 'Đăng xuất',
          icon: <ArrowLeft />,
          separatorBefore: true,
          disabled: signingOut,
          onSelect: () => void signOut(),
        },
      ]}
      row={
        FEATURES.themeChoice
          ? {
              label: 'Giao diện',
              before: 'sign-out',
              control: (
                <SegmentedControl
                  label="Giao diện"
                  options={THEME_OPTIONS}
                  value={choice}
                  onValueChange={(value) => choose(value as ThemeChoice)}
                />
              ),
            }
          : undefined
      }
    />
  );
}
