import { Button } from '@fintrack/ui';
import { useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '../lib/auth-client.js';
import { AuthNotice } from './auth-notice.js';

async function googleIsEnabled(signal: AbortSignal): Promise<boolean> {
  const response = await fetch('/api/auth-config', { signal });
  if (!response.ok) return false;
  const config = (await response.json()) as { google?: unknown } | null;
  return config?.google === true;
}

export function useGoogleSignIn(path: '/sign-in' | '/sign-up') {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void googleIsEnabled(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setEnabled(value);
      })
      .catch(() => {
        // An unavailable capability must not block the password form.
      });
    return () => controller.abort();
  }, []);
  const callbackFailed = useLocation({
    select: (location) =>
      new URLSearchParams(location.searchStr).get('google') === 'failed',
  });
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<boolean | null>(null);

  async function start() {
    if (!enabled || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: new URL('/', window.location.origin).href,
        errorCallbackURL: new URL(path, window.location.origin).href,
      });
      if (error) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { enabled, pending, failed: failed ?? callbackFailed, start };
}

export function GoogleSignIn({
  google,
  disabled,
}: {
  google: ReturnType<typeof useGoogleSignIn>;
  disabled: boolean;
}) {
  return (
    <>
      {google.failed ? (
        <AuthNotice
          tone="danger"
          title="Không thể đăng nhập bằng Google. Vui lòng thử lại hoặc dùng email và mật khẩu."
          alert
        />
      ) : null}
      {google.enabled ? (
        <Button
          variant="secondary"
          size="lg"
          loading={google.pending}
          disabled={disabled}
          className="w-full"
          onClick={google.start}
        >
          Tiếp tục với Google
        </Button>
      ) : null}
    </>
  );
}
