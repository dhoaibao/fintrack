import { Button, Input, useCopy, useLanguage, useToast } from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { FEATURES } from '../lib/features.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
  type AuthClientError,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch, NoticeText } from './auth-notice.js';
import { AUTH_COPY } from './copy.js';
import { GoogleSignIn, useGoogleSignIn } from './google-sign-in.js';

export function SignUpPage() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const google = useGoogleSignIn('/sign-up');
  const language = useLanguage();
  const shared = useCopy(AUTH_COPY);
  const copy = shared.signUp;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // What is missing and what failed, not their words: those follow the
  // language, which this screen can change.
  const [missing, setMissing] = useState({
    name: false,
    email: false,
    password: false,
  });
  const [failure, setFailure] = useState<{
    error: AuthClientError | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || google.pending) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const next = {
      name: !trimmedName,
      email: !trimmedEmail,
      password: password.length < 8,
    };
    setMissing(next);
    setFailure(null);
    if (next.name || next.email || next.password) return;

    setSubmitting(true);

    try {
      const result = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
        callbackURL: getVerifyEmailCallbackUrl(),
        ...(FEATURES.languageChoice && { language }),
      });

      if (result.error) {
        setFailure({ error: result.error });
        return;
      }

      setSubmittedEmail(trimmedEmail);
    } catch {
      setFailure({ error: null });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!submittedEmail) return;
    setResending(true);
    setFailure(null);

    try {
      const result = await authClient.sendVerificationEmail({
        email: submittedEmail,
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

  if (submittedEmail) {
    return (
      <AuthLayout title={shared.checkInbox} description={copy.sentDescription}>
        <div className="flex flex-col gap-4">
          <AuthNotice tone="primary" title={copy.sentTo(submittedEmail)}>
            <NoticeText>{copy.openLink}</NoticeText>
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
            loading={resending}
            onClick={handleResend}
            className="w-full"
          >
            {shared.resendVerification}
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
          label={copy.name}
          name="name"
          autoComplete="name"
          placeholder={copy.namePlaceholder}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={missing.name ? copy.nameMissing : undefined}
          className="max-md:h-11"
        />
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
          autoComplete="new-password"
          placeholder={copy.passwordPlaceholder}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={missing.password ? shared.passwordShort : undefined}
          className="max-md:h-11"
        />

        {failure ? (
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage(failure.error, language)}
            alert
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

        <AuthSwitch question={copy.hasAccount} to="/sign-in">
          {copy.signIn}
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
