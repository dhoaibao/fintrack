import { Button, Input, useCopy, useLanguage, useToast } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
  type AuthClientError,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch } from './auth-notice.js';
import { AUTH_COPY } from './copy.js';
import { GoogleSignIn, useGoogleSignIn } from './google-sign-in.js';

export function SignInPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const { toast } = useToast();
  const google = useGoogleSignIn('/sign-in');
  const language = useLanguage();
  const shared = useCopy(AUTH_COPY);
  const copy = shared.signIn;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // What is missing and what failed, not their words: those follow the
  // language, which this screen can change.
  const [missing, setMissing] = useState({ email: false, password: false });
  const [failure, setFailure] = useState<{
    error: AuthClientError | null;
  } | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || google.pending) return;
    const trimmedEmail = email.trim();
    const next = { email: !trimmedEmail, password: !password };
    setMissing(next);
    setFailure(null);
    if (next.email || next.password) return;

    setUnverifiedEmail(null);
    setSubmitting(true);

    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        setFailure({ error: result.error });
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(trimmedEmail);
        }
        return;
      }

      await navigate({ to: '/', replace: true });
    } catch {
      setFailure({ error: null });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!unverifiedEmail) return;
    setResending(true);

    try {
      const result = await authClient.sendVerificationEmail({
        email: unverifiedEmail,
        callbackURL: getVerifyEmailCallbackUrl(),
      });
      if (result.error) {
        setFailure({ error: result.error });
        return;
      }
      toast({
        tone: 'success',
        title: shared.resentVerification,
        description: copy.resentLine,
      });
    } catch {
      setFailure({ error: null });
    } finally {
      setResending(false);
    }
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
          error={missing.email ? shared.emailMissing : undefined}
          className="max-md:h-11"
        />
        <Input
          label={shared.password}
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder={copy.passwordPlaceholder}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={missing.password ? copy.passwordMissing : undefined}
          className="max-md:h-11"
        />
        <div className="-mt-3 flex justify-end">
          <Link
            to="/forgot-password"
            className="inline-flex min-h-11 items-center rounded-badge px-1.5 text-small leading-[19px] font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-halo-button"
          >
            {copy.forgot}
          </Link>
        </div>

        {failure ? (
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage(failure.error, language)}
            alert
            action={
              unverifiedEmail ? (
                <button
                  type="button"
                  disabled={resending}
                  aria-busy={resending || undefined}
                  onClick={handleResend}
                  className="relative mt-1.5 inline-flex cursor-pointer items-center gap-1.5 self-start rounded-badge text-small leading-[19px] font-semibold text-danger underline outline-hidden focus-visible:shadow-halo-button disabled:cursor-default disabled:opacity-40 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-3.5"
                >
                  {resending ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-button-spin"
                      strokeWidth={2.4}
                    />
                  ) : null}
                  {shared.resendVerification}
                </button>
              ) : null
            }
          />
        ) : null}

        <Button
          type="submit"
          size="lg"
          loading={submitting}
          disabled={google.pending}
          className="w-full"
        >
          {copy.submit}
        </Button>
        <GoogleSignIn google={google} disabled={submitting} />

        <AuthSwitch question={copy.noAccount} to="/sign-up">
          {copy.signUp}
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
