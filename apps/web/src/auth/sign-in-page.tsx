import { Button, Input, useToast } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';

export function SignInPage() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const { toast } = useToast();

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
        />

        {formError ? (
          <div
            role="alert"
            className="flex flex-col gap-2.5 rounded-md bg-danger-bg px-4 py-3 text-small font-semibold text-danger-fg"
          >
            <p>{formError}</p>
            {unverifiedEmail ? (
              <Button
                variant="secondary"
                size="sm"
                loading={resending}
                onClick={handleResend}
                className="h-11 self-start sm:h-9"
              >
                Gửi lại email xác thực
              </Button>
            ) : null}
          </div>
        ) : null}

        <Button type="submit" loading={submitting} className="mt-1 w-full">
          Đăng nhập
        </Button>

        <p className="flex flex-wrap items-center justify-center gap-1 pt-1 text-body-sm text-ink-500">
          <span>Chưa có tài khoản?</span>
          <Link
            to="/sign-up"
            className="inline-flex min-h-11 items-center px-1.5 font-semibold text-brand-700 hover:underline"
          >
            Đăng ký
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
