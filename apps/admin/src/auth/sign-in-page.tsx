import { Button, Input } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { Redirect } from '../lib/redirect.js';
import { AuthColumn } from './auth-column.js';
import { mapAuthErrorMessage } from './auth-errors.js';

const SIGN_IN_NOTE =
  'Trang quản trị chỉ hỗ trợ đăng nhập bằng email và mật khẩu. Nếu bạn chỉ dùng Google, hãy đặt mật khẩu qua mục "Quên mật khẩu" trong ứng dụng FinTrack.';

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

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session?.user) {
    return <Redirect to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim();
    const nextErrors: typeof fieldErrors = {
      ...(!trimmedEmail && { email: 'Vui lòng nhập email.' }),
      ...(!password && { password: 'Vui lòng nhập mật khẩu.' }),
    };
    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });
      if (result.error) {
        setFormError(mapAuthErrorMessage(result.error));
        return;
      }
      await navigate({ to: '/', replace: true });
    } catch {
      setFormError(mapAuthErrorMessage(null));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthColumn>
      <h1 className="text-h1 text-text">Đăng nhập quản trị</h1>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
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
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          className="max-md:h-11"
        />
        {formError ? <Failure message={formError} /> : null}
        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Đăng nhập
        </Button>
        <p className="text-caption text-text-muted">{SIGN_IN_NOTE}</p>
      </form>
    </AuthColumn>
  );
}
