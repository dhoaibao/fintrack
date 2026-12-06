import { Button, Input, useToast } from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import {
  getVerifyEmailCallbackUrl,
  mapAuthErrorMessage,
} from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import { AuthNotice, AuthSwitch, NoticeText } from './auth-notice.js';
import { GoogleSignIn, useGoogleSignIn } from './google-sign-in.js';

export function SignUpPage() {
  const { data: session } = authClient.useSession();
  const { toast } = useToast();
  const google = useGoogleSignIn('/sign-up');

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
    if (submitting || google.pending) return;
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
          <AuthNotice tone="primary" title={`Đã gửi tới ${submittedEmail}`}>
            <NoticeText>
              Mở liên kết trong email để xác thực rồi đăng nhập.
            </NoticeText>
          </AuthNotice>

          {formError ? (
            <AuthNotice tone="danger" title={formError} alert />
          ) : null}

          <Button
            variant="secondary"
            size="lg"
            loading={resending}
            onClick={handleResend}
            className="w-full"
          >
            Gửi lại email xác thực
          </Button>

          <AuthSwitch to="/sign-in">Quay lại đăng nhập</AuthSwitch>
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
          className="max-md:h-11"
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
          className="max-md:h-11"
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
          className="max-md:h-11"
        />

        {formError ? (
          <AuthNotice tone="danger" title={formError} alert />
        ) : null}

        <Button
          type="submit"
          size="lg"
          loading={submitting}
          disabled={google.pending}
          className="w-full"
        >
          Đăng ký
        </Button>
        <GoogleSignIn google={google} disabled={submitting} />

        <AuthSwitch question="Đã có tài khoản?" to="/sign-in">
          Đăng nhập
        </AuthSwitch>
      </form>
    </AuthLayout>
  );
}
