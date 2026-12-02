/** The notification switches of a member. No artboard draws it (ADR-038). */
import type { NotificationSetting } from '@fintrack/shared';
import { Button, Card, Skeleton, useToast } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { ChevronLeft, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { Switch } from '../ai-providers/switch.js';
import { setNotificationSetting } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { SettingsNav } from '../settings/settings-nav.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { SETTINGS_COPY, TYPE_COPY } from './copy.js';
import {
  notificationSettingsQueryKey,
  useNotificationSettingsQuery,
} from './queries.js';

export function NotificationSettingsPage() {
  const phone = useIsMobileViewport();
  const router = useRouter();
  const navigate = useNavigate();

  if (phone) {
    return (
      <div className="flex flex-col gap-3.5">
        <header className="flex items-center gap-2.5 pt-2 pb-1">
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={SETTINGS_COPY.back}
            onClick={() => {
              if (router.history.canGoBack()) router.history.back();
              else void navigate({ to: '/' });
            }}
            className="size-11 bg-card"
          >
            <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          </Button>
          <h1 className="flex-1 text-[17px] font-bold">
            {SETTINGS_COPY.heading}
          </h1>
        </header>
        <p className="px-1 text-body-sm text-ink-600">{SETTINGS_COPY.intro}</p>
        <Switches />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-5">
      <SettingsNav current="notifications" className="col-span-3" />
      <div className="col-span-9 flex min-w-0 flex-col gap-5">
        <header className="flex flex-col gap-1">
          <h1 className="text-legacy-h2 font-bold tracking-[-0.03em]">
            {SETTINGS_COPY.title}
          </h1>
          <p className="text-legacy-body text-ink-600">{SETTINGS_COPY.intro}</p>
        </header>
        <Switches />
      </div>
    </div>
  );
}

function Switches() {
  const { userId, workspaceId } = useActiveWorkspace();
  const { data: session } = authClient.useSession();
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
      <Card className="flex flex-col items-center gap-3 p-6 text-center">
        <p role="alert" className="text-legacy-body font-semibold">
          {SETTINGS_COPY.loadError}
        </p>
        <Button
          variant="secondary"
          onClick={() => void query.refetch()}
          className="h-11"
        >
          <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {SETTINGS_COPY.retry}
        </Button>
      </Card>
    ) : (
      <div role="status" aria-label={SETTINGS_COPY.loading}>
        <Skeleton className="h-52 w-full rounded-xl" />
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
      {session?.user && !session.user.emailVerified ? (
        <p className="rounded-lg bg-warning-bg px-4 py-3 text-body-sm font-medium text-warning-fg">
          {SETTINGS_COPY.unverified}
        </p>
      ) : null}
      {query.data.settings.map((stored) => {
        // What is being saved shows at once.
        const setting = saving?.type === stored.type ? saving : stored;
        const words = TYPE_COPY[setting.type];
        const channels = [
          ['inApp', SETTINGS_COPY.inApp],
          ['email', SETTINGS_COPY.email],
        ] as const;
        return (
          <section
            key={setting.type}
            className="flex flex-col gap-2 rounded-xl bg-card p-5 lg:p-7"
          >
            <h2 className="text-h3 font-bold tracking-[-0.02em]">
              {words.title}
            </h2>
            <p className="text-body-sm text-ink-600">{words.description}</p>
            {channels.map(([channel, label]) => (
              <div
                key={channel}
                className="flex min-h-[52px] items-center justify-between gap-3 border-t-2 border-ink-100"
              >
                <span aria-hidden="true" className="text-body-sm font-semibold">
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
          </section>
        );
      })}
    </>
  );
}
