import { Button, Input, Skeleton, useToast } from '@fintrack/ui';
import { Link, useLocation } from '@tanstack/react-router';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';

export function VerifyEmailPage() {
  const location = useLocation();
  const { data: session, isPending } = authClient.useSession();
  const { toast } = useToast();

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
      setEmailError('Vui lòng nhập email để nhận liên kết mới.');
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
        title: 'Đã gửi lại email xác thực',
        description: 'Vui lòng kiểm tra hộp thư của bạn.',
      });
    } catch {
      setResendError(mapAuthErrorMessage(null));
    } finally {
      setResending(false);
    }
  }

  if (errorParam) {
    return (
      <AuthLayout
        title="Xác thực chưa hoàn tất"
        description="Liên kết xác thực không hợp lệ hoặc đã hết hạn."
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg bg-danger-bg p-4 text-danger-fg"
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0"
              strokeWidth={2}
            />
            <span className="text-body-sm font-semibold">
              {mapAuthErrorMessage({ code: errorParam.toUpperCase() })}
            </span>
          </div>

          <form
            onSubmit={handleResend}
            noValidate
            className="flex flex-col gap-3"
          >
            <Input
              label="Email nhận liên kết mới"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="ban@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={emailError ?? undefined}
            />
            {resendError ? (
              <p
                role="alert"
                className="rounded-md bg-danger-bg px-4 py-3 text-small font-semibold text-danger-fg"
              >
                {resendError}
              </p>
            ) : null}
            <Button type="submit" loading={resending} className="w-full">
              Gửi lại email xác thực
            </Button>
          </form>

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

  if (isPending) {
    return (
      <AuthLayout
        title="Đang kiểm tra xác thực"
        description="Vui lòng đợi trong giây lát."
      >
        <div
          aria-label="Đang kiểm tra xác thực"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </AuthLayout>
    );
  }

  if (session?.user) {
    return <Redirect to="/" />;
  }

  return (
    <AuthLayout
      title="Email đã được xác thực"
      description="Tài khoản FinTrack của bạn đã sẵn sàng sử dụng."
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3 rounded-lg bg-success-bg p-4 text-success-fg">
          <CheckCircle2
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
            strokeWidth={2}
          />
          <span className="text-body-sm font-semibold">
            Đăng nhập bằng email vừa xác thực để mở không gian làm việc của bạn.
          </span>
        </div>
        <Link
          to="/sign-in"
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-brand-600 px-6 text-body-sm font-semibold text-primary-foreground hover:bg-brand-700"
        >
          Đăng nhập
        </Link>
      </div>
    </AuthLayout>
  );
}
