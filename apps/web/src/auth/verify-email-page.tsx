import { Button, Input, Skeleton, useToast } from '@fintrack/ui';
import { Link, useLocation } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch, NoticeText } from './auth-notice.js';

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
          <AuthNotice
            tone="danger"
            title={mapAuthErrorMessage({ code: errorParam.toUpperCase() })}
            alert
          >
            <NoticeText>Nhập email để nhận liên kết mới.</NoticeText>
          </AuthNotice>

          <form
            onSubmit={handleResend}
            noValidate
            className="flex flex-col gap-4"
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
              Gửi lại email xác thực
            </Button>
          </form>

          <AuthSwitch to="/sign-in">Quay lại đăng nhập</AuthSwitch>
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
          role="status"
          aria-label="Đang kiểm tra xác thực"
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
    <AuthLayout
      title="Email đã được xác thực"
      description="Tài khoản FinTrack của bạn đã sẵn sàng sử dụng."
    >
      <div className="flex flex-col gap-4">
        <AuthNotice tone="success" title="Xác thực thành công">
          <NoticeText>Đăng nhập để mở không gian làm việc của bạn.</NoticeText>
        </AuthNotice>
        <Link
          to="/sign-in"
          // The look of the primary button; it leads to a screen.
          className="inline-flex h-11 w-full items-center justify-center rounded-control border border-primary bg-primary px-4.5 text-body font-semibold text-on-primary outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button dark:hover:brightness-[1.08]"
        >
          Đăng nhập
        </Link>
      </div>
    </AuthLayout>
  );
}
