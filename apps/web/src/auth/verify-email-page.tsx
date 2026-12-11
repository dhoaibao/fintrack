import { Button, Input, Skeleton, useCopy, useToast } from '@fintrack/ui';
import { useLocation } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import {
  AuthNotice,
  AuthPrimaryLink,
  AuthSwitch,
  NoticeText,
} from './auth-notice.js';
import { AUTH_COPY } from './copy.js';

export function VerifyEmailPage() {
  const location = useLocation();
  const { data: session, isPending } = authClient.useSession();
  const { toast } = useToast();
  const shared = useCopy(AUTH_COPY);
  const copy = shared.verify;

  const search = location.search as Record<string, unknown>;
  const errorParam =
    typeof search.error === 'string' && search.error.trim().length > 0
      ? search.error
      : null;
  const initialEmail = typeof search.email === 'string' ? search.email : '';

  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError(copy.emailMissing);
      return;
    }

    setEmailError(null);
    setResendError(null);
    setResending(true);

    try {
      const result = await authClient.sendVerificationEmail({
        email: trimmed,
        callbackURL: getVerifyEmailCallbackUrl(),
      });
      if (result.error) {
        setResendError(mapAuthErrorMessage(result.error));
        return;
      }
      toast({
        tone: 'success',
        title: shared.resentVerification,
        description: copy.resentLine,
      });
    } catch {
      setResendError(mapAuthErrorMessage(null));
    } finally {
      setResending(false);
    }
  }

  if (errorParam) {
    return (
      <AuthLayout title={copy.failedTitle} description={copy.failedDescription}>
        <div className="flex flex-col gap-4">
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage({ code: errorParam.toUpperCase() })}
            alert
          >
            <NoticeText>{copy.failedLine}</NoticeText>
          </AuthNotice>

          <form
            onSubmit={handleResend}
            noValidate
            className="flex flex-col gap-4"
          >
            <Input
              label={copy.newEmail}
              name="email"
              type="email"
              autoComplete="email"
              placeholder={shared.emailPlaceholder}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={emailError ?? undefined}
              className="max-md:h-11"
            />
            {resendError ? (
              <AuthNotice tone="danger" title={resendError} alert />
            ) : null}
            <Button
              type="submit"
              size="lg"
              loading={resending}
              className="w-full"
            >
              {shared.resendVerification}
            </Button>
          </form>

          <AuthSwitch to="/sign-in">{shared.backToSignIn}</AuthSwitch>
        </div>
      </AuthLayout>
    );
  }

  if (isPending) {
    return (
      <AuthLayout title={copy.checking} description={copy.wait}>
        <div
          role="status"
          aria-label={copy.checking}
          className="flex flex-col gap-4"
        >
          <Skeleton className="h-17 w-full rounded-notice" />
          <Skeleton className="h-11 w-full rounded-control" />
        </div>
      </AuthLayout>
    );
  }

  if (session?.user) {
    return <Redirect to="/" />;
  }

  return (
    <AuthLayout title={copy.doneTitle} description={copy.doneDescription}>
      <div className="flex flex-col gap-4">
        <AuthNotice tone="success" title={copy.success}>
          <NoticeText>{copy.successLine}</NoticeText>
        </AuthNotice>
        <AuthPrimaryLink to="/sign-in">{copy.signIn}</AuthPrimaryLink>
      </div>
    </AuthLayout>
  );
}
