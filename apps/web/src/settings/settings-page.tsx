/** The page "Cài đặt": one way to every setting (ADR-084). */
import { Button, Card, SegmentedControl, cn } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { Bell, ChevronLeft, Cpu, SunMoon } from 'lucide-react';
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
import { SETTINGS_PAGE as COPY } from './copy.js';
import { ACCOUNT_PATH } from './path.js';
import { LinkRow, ROW, RowFace } from './rows.js';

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
          // "Cài đặt" is reached from "Tài khoản" on a phone (ADR-084).
          onClick={() => void navigate({ to: ACCOUNT_PATH })}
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
