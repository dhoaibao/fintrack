/** The notification switches of a member (ADR-038), as S07b draws them. */
import type { NotificationSetting } from '@fintrack/shared';
import {
  Button,
  Card,
  RedesignScope,
  Skeleton,
  Switch,
  useToast,
} from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  MailCheck,
  RotateCcw,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { setNotificationSetting } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { SearchField } from '../shell/search-field.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { SETTINGS_COPY, TYPE_COPY } from './copy.js';
import {
  notificationSettingsQueryKey,
  useNotificationSettingsQuery,
} from './queries.js';

/** The settings of a member, under the header that every state has. */
export function NotificationSettingsPage() {
  const phone = useMediaQuery(PHONE_QUERY);
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useIsMobileViewport();
  const router = useRouter();
  const navigate = useNavigate();

  return (
    <RedesignScope>
      <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 max-md:pb-8 md:gap-6">
        {phone ? (
          <header className="flex items-center gap-2.5">
            <Button
              variant="secondary"
              size="icon-lg"
              aria-label={SETTINGS_COPY.back}
              onClick={() => {
                if (router.history.canGoBack()) router.history.back();
                else void navigate({ to: '/' });
              }}
              className="shrink-0 [&_svg]:size-[17px]"
            >
              <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
            </Button>
            <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
              {SETTINGS_COPY.title}
            </h1>
          </header>
        ) : (
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-1.5 text-small leading-[19px] text-text-muted">
                <span>{SETTINGS_COPY.settings}</span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 flex-none"
                />
                <span className="font-semibold text-text-2">
                  {SETTINGS_COPY.title}
                </span>
              </div>
              <h1 className="text-h1 text-text">{SETTINGS_COPY.title}</h1>
              <p className="text-body text-text-muted">{SETTINGS_COPY.intro}</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <SearchField />
              {narrow ? <AddTransactionButton /> : null}
            </div>
          </header>
        )}
        {phone ? (
          <p className="text-small leading-[19px] text-text-muted">
            {SETTINGS_COPY.intro}
          </p>
        ) : null}
        <div className="flex flex-col gap-3 md:max-w-180 md:gap-4">
          <Unverified />
          <Switches />
        </div>
      </section>
    </RedesignScope>
  );
}

/** No email leaves for an address that is not verified. */
function Unverified() {
  const { data: session } = authClient.useSession();
  const user = session?.user;
  if (!user || user.emailVerified) return null;
  return (
    <div className="flex items-start gap-3 rounded-notice border border-warning/30 bg-warning-soft px-4 py-3.5">
      <span
        aria-hidden="true"
        className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-warning"
      >
        <CircleAlert className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-body font-semibold text-text">
          {SETTINGS_COPY.unverifiedTitle}
        </h2>
        <p className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
          {SETTINGS_COPY.unverified(user.email)}
        </p>
      </div>
    </div>
  );
}

const CHANNELS = [
  ['inApp', SETTINGS_COPY.inApp, Bell],
  ['email', SETTINGS_COPY.email, MailCheck],
] as const;

function Switches() {
  const { userId, workspaceId } = useActiveWorkspace();
  const query = useNotificationSettingsQuery(userId, workspaceId);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  // One change at a time, so that two writes cannot cross.
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  /** The change that is on its way, which shows before it is saved. */
  const [saving, setSaving] = useState<NotificationSetting | null>(null);

  if (!query.data) {
    return query.isError && !query.isFetching ? (
      <Card className="flex flex-col items-center gap-3 py-8 text-center">
        <p role="alert" className="text-body font-semibold text-text">
          {SETTINGS_COPY.loadError}
        </p>
        <Button
          variant="secondary"
          onClick={() => void query.refetch()}
          className="max-md:h-11"
        >
          <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {SETTINGS_COPY.retry}
        </Button>
      </Card>
    ) : (
      <div
        role="status"
        aria-label={SETTINGS_COPY.loading}
        className="flex flex-col gap-3 md:gap-4"
      >
        <Skeleton className="h-45 w-full rounded-card" />
        <Skeleton className="h-45 w-full rounded-card" />
      </div>
    );
  }

  async function change(next: NotificationSetting) {
    if (running.current || !userId || !workspaceId) return;
    running.current = true;
    setBusy(true);
    setSaving(next);
    const key = notificationSettingsQueryKey(userId, workspaceId);
    try {
      // A read that is already on its way started before this change: its
      // answer would put the old switches back over the saved ones.
      await queryClient.cancelQueries({ queryKey: key });
      const saved = await setNotificationSetting(workspaceId, next.type, {
        inApp: next.inApp,
        email: next.email,
      });
      queryClient.setQueryData(key, saved);
    } catch {
      toast({
        tone: 'error',
        title: SETTINGS_COPY.saveError,
        action: { label: SETTINGS_COPY.close, onClick: () => {} },
      });
      // The switch goes back at once. The server may or may not have taken
      // the change, so the switches stay off limits until it is read again.
      setSaving(null);
      await queryClient.invalidateQueries({ queryKey: key });
    }
    setSaving(null);
    setBusy(false);
    running.current = false;
  }

  return (
    <>
      {query.data.settings.map((stored) => {
        // What is being saved shows at once.
        const setting = saving?.type === stored.type ? saving : stored;
        const words = TYPE_COPY[setting.type];
        return (
          <Card key={setting.type} className="flex flex-col">
            <h2 className="text-card-title text-text">{words.title}</h2>
            <p className="text-small leading-[19px] text-text-muted">
              {words.description}
            </p>
            <div className="mt-2">
              {CHANNELS.map(([channel, label, Icon]) => (
                <div
                  key={channel}
                  className="flex min-h-13 items-center justify-between gap-3 border-t border-border"
                >
                  <span
                    aria-hidden="true"
                    className="flex items-center gap-2.5 text-body text-text"
                  >
                    <Icon className="size-4" strokeWidth={2} />
                    {label}
                  </span>
                  <Switch
                    checked={setting[channel]}
                    disabled={busy}
                    label={SETTINGS_COPY.switchLabel(words.title, label)}
                    onChange={(checked) =>
                      void change({ ...stored, [channel]: checked })
                    }
                    className="min-h-11 min-w-11 justify-end"
                  />
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </>
  );
}
