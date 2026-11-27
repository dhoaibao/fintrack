import { Button, Input, useToast } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';

export function SignUpPage() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const nextErrors: typeof fieldErrors = {};

    if (!trimmedName) {
      nextErrors.name = 'Vui lòng nhập họ và tên.';
    }
    if (!trimmedEmail) {
      nextErrors.email = 'Vui lòng nhập email.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    try {
      const result = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
        callbackURL: getVerifyEmailCallbackUrl(),
      });

      if (result.error) {
        setFormError(mapAuthErrorMessage(result.error));
        return;
      }

      setSubmittedEmail(trimmedEmail);
    } catch {
      setFormError(mapAuthErrorMessage(null));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!submittedEmail) return;
    setResending(true);
    setFormError(null);

    try {
      const result = await authClient.sendVerificationEmail({
        email: submittedEmail,
        callbackURL: getVerifyEmailCallbackUrl(),
      });
      if (result.error) {
        setFormError(mapAuthErrorMessage(result.error));
        return;
      }
      toast({
        tone: 'success',
        title: 'Đã gửi lại email xác thực',
        description: 'Vui lòng kiểm tra hộp thư đến và thư rác.',
      });
    } catch {
      setFormError(mapAuthErrorMessage(null));
    } finally {
      setResending(false);
    }
  }

  if (submittedEmail) {
    return (
      <AuthLayout
        title="Kiểm tra hộp thư của bạn"
        description="Chúng tôi đã gửi liên kết xác thực để kích hoạt tài khoản FinTrack."
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-lg bg-brand-50 p-4 text-brand-900">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-brand-700">
              <MailCheck
                aria-hidden="true"
                className="size-5"
                strokeWidth={2}
              />
            </span>
            <div className="flex flex-col gap-1 text-body-sm">
              <span className="font-semibold">
                Email đã được gửi tới {submittedEmail}
              </span>
              <span className="text-ink-600">
                Mở liên kết trong email để xác thực rồi đăng nhập.
              </span>
            </div>
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-md bg-danger-bg px-4 py-3 text-small font-semibold text-danger-fg"
            >
              {formError}
            </p>
          ) : null}

          <Button
            variant="secondary"
            loading={resending}
            onClick={handleResend}
            className="w-full"
          >
            Gửi lại email xác thực
          </Button>

          <div className="flex justify-center">
            <Link
              to="/sign-in"
              className="inline-flex min-h-11 items-center px-3 text-body-sm font-semibold text-brand-700 hover:underline"
            >
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Tạo tài khoản"
      description="Bắt đầu ghi chép thu chi hằng ngày bằng tiếng Việt."
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Họ và tên"
          name="name"
          autoComplete="name"
          placeholder="Nguyễn Minh Anh"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
        />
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
          autoComplete="new-password"
          placeholder="Ít nhất 8 ký tự"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
        />

        {formError ? (
          <p
            role="alert"
            className="rounded-md bg-danger-bg px-4 py-3 text-small font-semibold text-danger-fg"
          >
            {formError}
          </p>
        ) : null}

        <Button type="submit" loading={submitting} className="mt-1 w-full">
          Đăng ký
        </Button>

        <p className="flex flex-wrap items-center justify-center gap-1 pt-1 text-body-sm text-ink-500">
          <span>Đã có tài khoản?</span>
          <Link
            to="/sign-in"
            className="inline-flex min-h-11 items-center px-1.5 font-semibold text-brand-700 hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
