/** The page "Cài đặt": one way to every setting (ADR-084). */
import { Button, Card, SegmentedControl, cn } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Cpu,
  SunMoon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { FEATURES } from '../lib/features.js';
import { useTheme, type ThemeChoice } from '../lib/theme.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { THEME_OPTIONS } from '../shell/account-menu.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { SearchField } from '../shell/search-field.js';
import { SETTINGS_PAGE as COPY } from './copy.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';
const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2.5';

function RowFace({
  icon: Icon,
  title,
  line,
}: {
  icon: LucideIcon;
  title: string;
  line?: string;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className="flex size-9 flex-none items-center justify-center rounded-icon bg-primary-soft text-primary"
      >
        <Icon className="size-[17px]" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold text-text">{title}</span>
        {line ? (
          <span className="text-caption font-medium text-text-muted">
            {line}
          </span>
        ) : null}
      </span>
    </>
  );
}

function LinkRow({
  to,
  icon,
  title,
  line,
}: {
  to: typeof AI_PROVIDERS_PATH | typeof NOTIFICATION_SETTINGS_PATH;
  icon: LucideIcon;
  title: string;
  line: string;
}) {
  return (
    <li>
      <Link
        to={to}
        search={{}}
        className={cn(ROW, 'text-left hover:bg-surface-2', FOCUS)}
      >
        <RowFace icon={icon} title={title} line={line} />
        <ChevronRight
          aria-hidden="true"
          className="size-4 flex-none text-text-muted"
          strokeWidth={2}
        />
      </Link>
    </li>
  );
}

function ThemeRow() {
  const { choice, choose } = useTheme();
  return (
    <li className={cn(ROW, 'flex-wrap')}>
      <RowFace icon={SunMoon} title={COPY.theme} />
      <SegmentedControl
        label={COPY.theme}
        options={THEME_OPTIONS}
        value={choice}
        onValueChange={(value) => choose(value as ThemeChoice)}
      />
    </li>
  );
}

function Header({ phone }: { phone: boolean }): ReactNode {
  const navigate = useNavigate();
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useMediaQuery(NARROW_QUERY);
  if (phone) {
    return (
      <header className="flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={COPY.back}
          // The overview, whose avatar opens the account menu, until the page
          // "Tài khoản" exists (navigation program, D1).
          onClick={() => void navigate({ to: '/' })}
          className="shrink-0 [&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {COPY.title}
        </h1>
      </header>
    );
  }
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-h1 text-text">{COPY.title}</h1>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <SearchField />
        {narrow ? <AddTransactionButton /> : null}
      </div>
    </header>
  );
}

export function SettingsPage() {
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 max-md:pb-8 md:gap-6">
      <Header phone={phone} />
      <Card padding="none" className="overflow-hidden md:max-w-180">
        <ul className="flex flex-col divide-y divide-border">
          <LinkRow
            to={AI_PROVIDERS_PATH}
            icon={Cpu}
            title={COPY.ai.title}
            line={COPY.ai.line}
          />
          <LinkRow
            to={NOTIFICATION_SETTINGS_PATH}
            icon={Bell}
            title={COPY.notifications.title}
            line={COPY.notifications.line}
          />
          {FEATURES.themeChoice ? <ThemeRow /> : null}
        </ul>
      </Card>
    </section>
  );
}
