import { Button, Input, useCopy, useLanguage } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { FEATURES } from '../lib/features.js';
import { Redirect } from '../lib/redirect.js';
import { AuthColumn } from './auth-column.js';
import { mapAuthErrorMessage, type AuthClientError } from './auth-errors.js';
import { AUTH_COPY } from './copy.js';
import { LanguageChoice } from './language-choice.js';

/** The danger callout of S09. */
function Failure({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-notice border border-danger/30 bg-danger-soft px-4 py-3.5">
      <span
        aria-hidden="true"
        className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-danger"
      >
        <CircleAlert className="size-4" strokeWidth={2} />
      </span>
      <p
        role="alert"
        className="min-w-0 flex-1 text-body font-semibold [overflow-wrap:anywhere] text-text"
      >
        {message}
      </p>
    </div>
  );
}

export function SignInPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const language = useLanguage();
  const copy = useCopy(AUTH_COPY);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // What is missing and what failed, not their words: those follow the
  // language, which this screen can change.
  const [missing, setMissing] = useState({ email: false, password: false });
  const [failure, setFailure] = useState<{
    error: AuthClientError | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim();
    const next = { email: !trimmedEmail, password: !password };
    setMissing(next);
    setFailure(null);
    if (next.email || next.password) return;

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });
      if (result.error) {
        setFailure({ error: result.error });
        return;
      }
      await navigate({ to: '/', replace: true });
    } catch {
      setFailure({ error: null });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthColumn>
      <h1 className="text-h1 text-text">{copy.title}</h1>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label={copy.email}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={missing.email ? copy.emailMissing : undefined}
          className="max-md:h-11"
        />
        <Input
          label={copy.password}
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={missing.password ? copy.passwordMissing : undefined}
          className="max-md:h-11"
        />
        {failure ? (
          <Failure message={mapAuthErrorMessage(failure.error, language)} />
        ) : null}
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {copy.signIn}
        </Button>
        <p className="text-caption text-text-muted">{copy.note}</p>
      </form>
      {FEATURES.languageChoice ? <LanguageChoice /> : null}
    </AuthColumn>
  );
}
