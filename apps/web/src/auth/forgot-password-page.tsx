/** Asking for the link that resets a password (ADR-063). */
import { Button, Input, useCopy, useLanguage, useToast } from '@fintrack/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getResetPasswordCallbackUrl,
  mapAuthErrorMessage,
  type AuthClientError,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch, NoticeText } from './auth-notice.js';
import { AUTH_COPY } from './copy.js';

/** How long the screen waits before it offers to send again. */
const RESEND_SECONDS = 45;

/**
 * The whole seconds left of a wait, and the start of a new one. It is read from
 * the clock, so a tab that was in the background is not behind.
 */
function useWait(seconds: number): [left: number, start: () => void] {
  // Set together, so that no frame shows a new deadline against an old time.
  const [clock, setClock] = useState({ until: 0, now: 0 });
  const left = Math.max(0, Math.ceil((clock.until - clock.now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => setClock((previous) => ({ ...previous, now: Date.now() })),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [clock.until, waiting]);
  const start = () => {
    const now = Date.now();
    setClock({ until: now + seconds * 1000, now });
  };
  return [left, start];
}

export function ForgotPasswordPage() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const language = useLanguage();
  const shared = useCopy(AUTH_COPY);
  const copy = shared.forgot;

  const [email, setEmail] = useState('');
  // What is missing and what failed, not their words: those follow the
  // language, which this screen can change.
  const [emailMissing, setEmailMissing] = useState(false);
  const [failure, setFailure] = useState<{
    error: AuthClientError | null;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [secondsLeft, startWait] = useWait(RESEND_SECONDS);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  /** Whether the request went through. The answer names no account. */
  async function send(to: string): Promise<boolean> {
    setFailure(null);
    setSending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: to,
        redirectTo: getResetPasswordCallbackUrl(),
      });
      if (result.error) {
        setFailure({ error: result.error });
        return false;
      }
      startWait();
      return true;
    } catch {
      setFailure({ error: null });
      return false;
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailMissing(true);
      setFailure(null);
      return;
    }
    setEmailMissing(false);
    if (await send(trimmed)) setSentTo(trimmed);
  }

  async function handleResend() {
    if (!sentTo) return;
    if (await send(sentTo)) {
      toast({
        tone: 'success',
        title: copy.resent,
        description: copy.resentLine,
      });
    }
  }

  if (sentTo) {
    return (
      <AuthLayout title={shared.checkInbox} description={copy.sentDescription}>
        <div className="flex flex-col gap-4">
          <AuthNotice tone="primary" title={copy.ifAccount(sentTo)}>
            <NoticeText>{copy.sentLine}</NoticeText>
          </AuthNotice>

          {failure ? (
            <AuthNotice
              tone="danger"
              title={mapAuthErrorMessage(failure.error, language)}
              alert
            />
          ) : null}

          <Button
            variant="secondary"
            size="lg"
            loading={sending}
            disabled={secondsLeft > 0}
            onClick={handleResend}
            className="w-full tabular-nums"
          >
            {secondsLeft > 0 ? copy.resendIn(secondsLeft) : copy.resend}
          </Button>

          <AuthSwitch to="/sign-in">{shared.backToSignIn}</AuthSwitch>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={copy.title} description={copy.description}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label={shared.email}
          name="email"
          type="email"
          autoComplete="email"
          placeholder={shared.emailPlaceholder}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailMissing ? shared.emailMissing : undefined}
          className="max-md:h-11"
        />

        {failure ? (
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage(failure.error, language)}
            alert
          />
        ) : null}

        <Button type="submit" size="lg" loading={sending} className="w-full">
          {copy.submit}
        </Button>

        <AuthSwitch question={copy.remembered} to="/sign-in">
          {copy.signIn}
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
