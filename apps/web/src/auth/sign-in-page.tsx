import { Button, Input, useToast } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch } from './auth-notice.js';
import { GoogleSignIn, useGoogleSignIn } from './google-sign-in.js';

export function SignInPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const { toast } = useToast();
  const google = useGoogleSignIn('/sign-in');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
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
    const nextErrors: typeof fieldErrors = {};

    if (!trimmedEmail) {
      nextErrors.email = 'Vui lòng nhập email.';
    }
    if (!password) {
      nextErrors.password = 'Vui lòng nhập mật khẩu.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setUnverifiedEmail(null);
    setSubmitting(true);

    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        setFormError(mapAuthErrorMessage(result.error));
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(trimmedEmail);
        }
        return;
      }

      await navigate({ to: '/', replace: true });
    } catch {
      setFormError(mapAuthErrorMessage(null));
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
        setFormError(mapAuthErrorMessage(result.error));
        return;
      }
      toast({
        tone: 'success',
        title: 'Đã gửi lại email xác thực',
        description: 'Vui lòng kiểm tra hộp thư để xác nhận tài khoản.',
      });
    } catch {
      setFormError(mapAuthErrorMessage(null));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout
      title="Đăng nhập"
      description="Theo dõi chi tiêu và quản lý ví cá nhân mỗi ngày."
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="ban@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
          className="max-md:h-11"
        />
        <Input
          label="Mật khẩu"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Nhập mật khẩu"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          className="max-md:h-11"
        />
        <div className="-mt-3 flex justify-end">
          <Link
            to="/forgot-password"
            className="inline-flex min-h-11 items-center rounded-badge px-1.5 text-small leading-[19px] font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-halo-button"
          >
            Quên mật khẩu?
          </Link>
        </div>

        {formError ? (
          <AuthNotice
            tone="danger"
            title={formError}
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
                  Gửi lại email xác thực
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
          Đăng nhập
        </Button>
        <GoogleSignIn google={google} disabled={submitting} />

        <AuthSwitch question="Chưa có tài khoản?" to="/sign-up">
          Đăng ký
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
