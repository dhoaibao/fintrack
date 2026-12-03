/** Setting a new password from the mailed link (ADR-063). */
import { Button, Input } from '@fintrack/ui';
import { useLocation } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { authClient } from '../lib/auth-client.js';
import { mapAuthErrorMessage, RESET_LINK_ERROR } from './auth-errors.js';
import { AuthLayout } from './auth-layout.js';
import {
  AuthNotice,
  AuthPrimaryLink,
  AuthSwitch,
  NoticeText,
} from './auth-notice.js';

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

  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<{ password?: string; again?: string }>(
    {},
  );
  const [formError, setFormError] = useState<string | null>(null);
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
    const next: typeof errors = {};
    if (password.length < MIN_LENGTH) {
      next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    } else if (password.length > MAX_LENGTH) {
      next.password = 'Mật khẩu tối đa 128 ký tự.';
    }
    if (again !== password) next.again = 'Hai mật khẩu chưa khớp.';
    setErrors(next);
    setFormError(null);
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
          setFormError(mapAuthErrorMessage(result.error));
        }
        return;
      }
      setSpent({ token, outcome: 'saved' });
      // Every session ended, so a session that this page still holds is read
      // again; "Đăng nhập" must not find it.
      await refetch?.();
    } catch {
      setFormError(mapAuthErrorMessage(null));
    } finally {
      setSaving(false);
    }
  }

  if (outcome === 'saved') {
    return (
      <AuthLayout
        title="Đặt mật khẩu mới"
        description="Mọi phiên đăng nhập cũ đã kết thúc."
      >
        <div className="flex flex-col gap-4">
          <AuthNotice tone="success" title="Đã đặt mật khẩu mới">
            <NoticeText>Đăng nhập bằng mật khẩu mới.</NoticeText>
          </AuthNotice>
          <AuthPrimaryLink to="/sign-in">Đăng nhập</AuthPrimaryLink>
        </div>
      </AuthLayout>
    );
  }

  if (refused || outcome === 'refused') {
    return (
      <AuthLayout
        title="Không đặt lại được mật khẩu"
        description="Mỗi liên kết dùng được một lần, trong 30 phút."
      >
        <div className="flex flex-col gap-4">
          <AuthNotice tone="danger" title={RESET_LINK_ERROR} alert>
            <NoticeText>Gửi liên kết mới để thử lại.</NoticeText>
          </AuthNotice>
          <AuthPrimaryLink to="/forgot-password">
            Gửi liên kết mới
          </AuthPrimaryLink>
          <AuthSwitch to="/sign-in">Quay lại đăng nhập</AuthSwitch>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Đặt mật khẩu mới"
      description="Sau khi đổi, mọi phiên đăng nhập sẽ kết thúc."
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Input
            label="Mật khẩu mới"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            className="max-md:h-11"
          />
          {errors.password ? null : (
            <p className="text-caption font-medium text-text-muted">
              Ít nhất 8 ký tự.
            </p>
          )}
        </div>
        <Input
          label="Nhập lại mật khẩu"
          name="passwordAgain"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
          error={errors.again}
          className="max-md:h-11"
        />

        {formError ? (
          <AuthNotice tone="danger" title={formError} alert />
        ) : null}

        <Button type="submit" size="lg" loading={saving} className="w-full">
          Đặt lại mật khẩu
        </Button>
      </form>
    </AuthLayout>
  );
}
