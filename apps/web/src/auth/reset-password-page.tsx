/** Setting a new password from the mailed link (ADR-063). */
import { Button, Input, useCopy, useLanguage } from '@fintrack/ui';
import { useLocation } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { mapAuthErrorMessage, type AuthClientError } from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import {
  AuthNotice,
  AuthPrimaryLink,
  AuthSwitch,
  NoticeText,
} from './auth-notice.js';
import { AUTH_COPY } from './copy.js';

/** The bounds that sign-up and the API hold a password to. */
const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

export function ResetPasswordPage() {
  const location = useLocation();
  const search = location.search as Record<string, unknown>;
  const token = textOf(search.token);
  // The API sends an unusable link here with `error` in place of a token.
  const refused = textOf(search.error) !== null || token === null;
  const { refetch } = authClient.useSession();
  const language = useLanguage();
  const shared = useCopy(AUTH_COPY);
  const copy = shared.reset;

  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  // What is wrong and what failed, not their words: those follow the
  // language, which this screen can change.
  const [wrong, setWrong] = useState<{
    password?: 'passwordShort' | 'passwordLong';
    again?: boolean;
  }>({});
  const [failure, setFailure] = useState<{
    error: AuthClientError | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  /** Of the link whose answer these two are, so a new link starts afresh. */
  const [spent, setSpent] = useState<{
    token: string;
    outcome: 'saved' | 'refused';
  } | null>(null);
  const outcome = spent && spent.token === token ? spent.outcome : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const next: typeof wrong = {};
    if (password.length < MIN_LENGTH) {
      next.password = 'passwordShort';
    } else if (password.length > MAX_LENGTH) {
      next.password = 'passwordLong';
    }
    if (again !== password) next.again = true;
    setWrong(next);
    setFailure(null);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (result.error) {
        if (result.error.code === 'INVALID_TOKEN') {
          setSpent({ token, outcome: 'refused' });
        } else {
          setFailure({ error: result.error });
        }
        return;
      }
      setSpent({ token, outcome: 'saved' });
      // Every session ended, so a session that this page still holds is read
      // again; "Đăng nhập" must not find it.
      await refetch?.();
    } catch {
      setFailure({ error: null });
    } finally {
      setSaving(false);
    }
  }

  if (outcome === 'saved') {
    return (
      <AuthLayout title={copy.title} description={copy.savedDescription}>
        <div className="flex flex-col gap-4">
          <AuthNotice tone="success" title={copy.saved}>
            <NoticeText>{copy.savedLine}</NoticeText>
          </AuthNotice>
          <AuthPrimaryLink to="/sign-in">{copy.signIn}</AuthPrimaryLink>
        </div>
      </AuthLayout>
    );
  }

  if (refused || outcome === 'refused') {
    return (
      <AuthLayout
        title={copy.refusedTitle}
        description={copy.refusedDescription}
      >
        <div className="flex flex-col gap-4">
          <AuthNotice tone="danger" title={copy.linkError} alert>
            <NoticeText>{copy.refusedLine}</NoticeText>
          </AuthNotice>
          <AuthPrimaryLink to="/forgot-password">
            {copy.newLink}
          </AuthPrimaryLink>
          <AuthSwitch to="/sign-in">{shared.backToSignIn}</AuthSwitch>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={copy.title} description={copy.description}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Input
            label={copy.newPassword}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={wrong.password ? shared[wrong.password] : undefined}
            className="max-md:h-11"
          />
          {wrong.password ? null : (
            <p className="text-caption font-medium text-text-muted">
              {copy.hint}
            </p>
          )}
        </div>
        <Input
          label={copy.again}
          name="passwordAgain"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
          error={wrong.again ? copy.mismatch : undefined}
          className="max-md:h-11"
        />

        {failure ? (
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage(failure.error, language)}
            alert
          />
        ) : null}

        <Button type="submit" size="lg" loading={saving} className="w-full">
          {copy.submit}
        </Button>
      </form>
    </AuthLayout>
  );
}
