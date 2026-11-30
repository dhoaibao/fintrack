/** The navigation of the settings on a wide screen: S-AI-Desktop.dc.html. */
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { Bell, Sparkle } from 'lucide-react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';

// The other sections of the canvas show once they exist.
const SECTIONS = [
  {
    key: 'ai',
    to: AI_PROVIDERS_PATH,
    label: 'Nhà cung cấp AI',
    Icon: Sparkle,
  },
  {
    key: 'notifications',
    to: NOTIFICATION_SETTINGS_PATH,
    label: 'Thông báo',
    Icon: Bell,
  },
] as const;

export function SettingsNav({
  current,
  className,
}: {
  current: (typeof SECTIONS)[number]['key'];
  className?: string;
}) {
  return (
    <nav
      aria-label="Cài đặt"
      className={cn(
        'flex flex-col gap-0.5 self-start rounded-xl bg-card p-3',
        className,
      )}
    >
      <span className="px-3.5 pt-2.5 pb-2 text-small font-semibold text-ink-500">
        Cài đặt
      </span>
      {SECTIONS.map(({ key, to, label, Icon }) => (
        <Link
          key={key}
          to={to}
          aria-current={key === current ? 'page' : undefined}
          className={cn(
            'flex h-12 items-center gap-3 rounded-md px-3.5 text-body-sm font-semibold outline-hidden focus-visible:shadow-button-ring',
            key === current
              ? 'bg-ink-900 text-card'
              : 'text-ink-700 hover:bg-ink-100',
          )}
        >
          <Icon aria-hidden="true" className="size-4.5" strokeWidth={2} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
