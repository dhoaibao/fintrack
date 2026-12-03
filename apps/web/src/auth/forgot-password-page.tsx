/** Asking for the link that resets a password (ADR-063). */
import { Button, Input, useToast } from '@fintrack/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getResetPasswordCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch, NoticeText } from './auth-notice.js';

/** How long the screen waits before it offers to send again. */
const RESEND_SECONDS = 45;

/**
 * The whole seconds left of a wait, and the start of a new one. It is read from
 * the clock, so a tab that was in the background is not behind.
 */
function useWait(seconds: number): [left: number, start: () => void] {
  // Set together, so that no frame shows a new deadline against an old time.
  const [clock, setClock] = useState({ until: 0, now: 0 });
  const left = Math.max(0, Math.ceil((clock.until - clock.now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => setClock((previous) => ({ ...previous, now: Date.now() })),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [clock.until, waiting]);
  const start = () => {
    const now = Date.now();
    setClock({ until: now + seconds * 1000, now });
  };
  return [left, start];
}

export function ForgotPasswordPage() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [secondsLeft, startWait] = useWait(RESEND_SECONDS);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  /** Whether the request went through. The answer names no account. */
  async function send(to: string): Promise<boolean> {
    setFormError(null);
    setSending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: to,
        redirectTo: getResetPasswordCallbackUrl(),
      });
      if (result.error) {
        setFormError(mapAuthErrorMessage(result.error));
        return false;
      }
      startWait();
      return true;
    } catch {
      setFormError(mapAuthErrorMessage(null));
      return false;
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError('Vui lòng nhập email.');
      setFormError(null);
      return;
    }
    setEmailError(null);
    if (await send(trimmed)) setSentTo(trimmed);
  }

  async function handleResend() {
    if (!sentTo) return;
    if (await send(sentTo)) {
      toast({
        tone: 'success',
        title: 'Đã gửi lại liên kết',
        description: 'Vui lòng kiểm tra hộp thư đến và thư rác.',
      });
    }
  }

  if (sentTo) {
    return (
      <AuthLayout
        title="Kiểm tra hộp thư của bạn"
        description="Mở liên kết trong email để đặt mật khẩu mới."
      >
        <div className="flex flex-col gap-4">
          <AuthNotice
            tone="primary"
            title={`Nếu ${sentTo} có tài khoản FinTrack`}
          >
            <NoticeText>
              Liên kết đặt lại đã được gửi tới đó, có hiệu lực trong 30 phút.
              Kiểm tra cả thư mục spam.
            </NoticeText>
          </AuthNotice>

          {formError ? (
            <AuthNotice tone="danger" title={formError} alert />
          ) : null}

          <Button
            variant="secondary"
            size="lg"
            loading={sending}
            disabled={secondsLeft > 0}
            onClick={handleResend}
            className="w-full tabular-nums"
          >
            {secondsLeft > 0
              ? `Gửi lại sau ${secondsLeft} giây`
              : 'Gửi lại liên kết'}
          </Button>

          <AuthSwitch to="/sign-in">Quay lại đăng nhập</AuthSwitch>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Quên mật khẩu"
      description="Nhập email đăng ký, FinTrack sẽ gửi liên kết đặt lại mật khẩu."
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
          error={emailError ?? undefined}
          className="max-md:h-11"
        />

        {formError ? (
          <AuthNotice tone="danger" title={formError} alert />
        ) : null}

        <Button type="submit" size="lg" loading={sending} className="w-full">
          Gửi liên kết đặt lại
        </Button>

        <AuthSwitch question="Nhớ ra rồi?" to="/sign-in">
          Đăng nhập
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
