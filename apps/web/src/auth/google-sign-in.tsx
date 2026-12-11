import { Button, useCopy, useLanguage } from '@fintrack/ui';
import { useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '../lib/auth-client.js';
import { FEATURES } from '../lib/features.js';
import { AuthNotice } from './auth-notice.js';
import { AUTH_COPY } from './copy.js';
import { GoogleLogo } from './google-logo.js';

async function googleIsEnabled(signal: AbortSignal): Promise<boolean> {
  const response = await fetch('/api/auth-config', { signal });
  if (!response.ok) return false;
  const config = (await response.json()) as { google?: unknown } | null;
  return config?.google === true;
}

export function useGoogleSignIn(path: '/sign-in' | '/sign-up') {
  const language = useLanguage();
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
  useEffect(() => {
    // Back from Google can restore this page as it was left, still pending.
    function release(event: PageTransitionEvent) {
      if (!event.persisted) return;
      inFlight.current = false;
      setPending(false);
    }
    window.addEventListener('pageshow', release);
    return () => window.removeEventListener('pageshow', release);
  }, []);

  async function start() {
    if (!enabled || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      const { data, error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: new URL('/', window.location.origin).href,
        errorCallbackURL: new URL(path, window.location.origin).href,
        // For the account that this sign-in may create (ADR-090).
        ...(FEATURES.languageChoice && { additionalData: { language } }),
      });
      // The client is now leaving for this address. A second start before the
      // page is gone would replace the OAuth state of the first.
      if (!error && data?.redirect && data.url) return;
    } catch {
      // Reported below, like every start that goes nowhere.
    }
    setFailed(true);
    inFlight.current = false;
    setPending(false);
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
  const copy = useCopy(AUTH_COPY).google;
  return (
    <>
      {google.failed ? (
        <AuthNotice tone="danger" title={copy.failed} alert />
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
          {/* Button shows its spinner while pending; two icons would crowd it. */}
          {google.pending ? null : <GoogleLogo />}
          {copy.start}
        </Button>
      ) : null}
    </>
  );
}
