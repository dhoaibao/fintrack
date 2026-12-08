/** The notification switches of a member (ADR-038), as S07b draws them. */
import type { NotificationSetting } from '@fintrack/shared';
import { Button, Card, Skeleton, Switch, useToast } from '@fintrack/ui';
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
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from '../auth/auth-errors.js';
import { setNotificationSetting } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { SearchField } from '../shell/search-field.js';
import { SETTINGS_PATH } from '../settings/path.js';
import { SETTINGS_COPY, TYPE_COPY } from './copy.js';
import {
  notificationSettingsQueryKey,
  useNotificationSettingsQuery,
} from './queries.js';

/** The settings of a member, under the header that every state has. */
export function NotificationSettingsPage() {
  const phone = useMediaQuery(PHONE_QUERY);
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useMediaQuery(NARROW_QUERY);
  const router = useRouter();
  const navigate = useNavigate();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  // No email leaves for an address that is not verified.
  const unverified = user && !user.emailVerified ? user.email : null;

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 max-md:pb-8 md:gap-6">
      {phone ? (
        <header className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label={SETTINGS_COPY.back}
            onClick={() => {
              if (router.history.canGoBack()) router.history.back();
              else void navigate({ to: SETTINGS_PATH });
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
              <ChevronRight aria-hidden="true" className="size-3.5 flex-none" />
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
        {unverified ? <Unverified email={unverified} /> : null}
        <Switches emailLocked={unverified !== null} />
      </div>
    </section>
  );
}

/** Why the email switches are locked, and the way to unlock them. */
function Unverified({ email }: { email: string }) {
  const { toast } = useToast();
  const [sending, setSending] = useState(false);

  async function resend() {
    setSending(true);
    const failed = (description: string) =>
      toast({
        tone: 'error',
        title: description,
        action: { label: SETTINGS_COPY.close, onClick: () => {} },
      });
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: getVerifyEmailCallbackUrl(),
      });
      if (result.error) {
        failed(mapAuthErrorMessage(result.error));
      } else {
        toast({
          tone: 'success',
          title: SETTINGS_COPY.resent,
          description: SETTINGS_COPY.resentLine,
        });
      }
    } catch {
      failed(mapAuthErrorMessage(null));
    } finally {
      setSending(false);
    }
  }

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
          {SETTINGS_COPY.unverified(email)}
        </p>
        <Button
          loading={sending}
          onClick={() => void resend()}
          className="mt-2 self-start max-md:h-11"
        >
          <MailCheck aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {SETTINGS_COPY.resend}
        </Button>
      </div>
    </div>
  );
}

const CHANNELS = [
  ['inApp', SETTINGS_COPY.inApp, Bell],
  ['email', SETTINGS_COPY.email, MailCheck],
] as const;

/**
 * A locked email switch shows off and cannot be turned. The lock writes nothing:
 * the stored choice stands, and a change of another switch sends it unchanged.
 */
function Switches({ emailLocked }: { emailLocked: boolean }) {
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
              {CHANNELS.map(([channel, label, Icon]) => {
                const locked = emailLocked && channel === 'email';
                return (
                  <div
                    key={channel}
                    className="flex min-h-13 items-center justify-between gap-3 border-t border-border"
                  >
                    <span className="flex min-w-0 items-center gap-2.5 text-body text-text">
                      <Icon
                        aria-hidden="true"
                        className="size-4 flex-none"
                        strokeWidth={2}
                      />
                      <span className="flex min-w-0 flex-col">
                        {/* The switch says the channel in its own name. */}
                        <span aria-hidden="true">{label}</span>
                        {locked ? (
                          <span className="text-caption font-medium text-text-muted">
                            {SETTINGS_COPY.needsVerified}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <Switch
                      checked={locked ? false : setting[channel]}
                      disabled={busy || locked}
                      label={SETTINGS_COPY.switchLabel(words.title, label)}
                      onChange={(checked) =>
                        void change({ ...stored, [channel]: checked })
                      }
                      className="min-h-11 min-w-11 justify-end"
                    />
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </>
  );
}
