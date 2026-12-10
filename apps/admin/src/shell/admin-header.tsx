import { Button, SegmentedControl } from '@fintrack/ui';
import { Brand } from '../auth/auth-column.js';
import { useSignOut } from '../auth/use-sign-out.js';
import { useTheme, type ThemeChoice } from '../lib/theme.js';

const THEME_OPTIONS = [
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
  { value: 'system', label: 'Hệ thống' },
];

export function AdminHeader() {
  const { choice, choose } = useTheme();
  const { signingOut, signOut } = useSignOut();

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-300 flex-wrap items-center gap-x-4 gap-y-3 px-8 py-3 max-md:px-4">
        <Brand size={32} />
        {/* Its own line below 768px. */}
        <div className="ml-auto flex items-center gap-3 max-md:w-full max-md:justify-between">
          <SegmentedControl
            label="Giao diện"
            options={THEME_OPTIONS}
            value={choice}
            onValueChange={(value) => choose(value as ThemeChoice)}
          />
          <Button
            variant="ghost"
            loading={signingOut}
            onClick={() => void signOut()}
            className="max-md:h-11"
          >
            Đăng xuất
          </Button>
        </div>
      </div>
    </header>
  );
}
