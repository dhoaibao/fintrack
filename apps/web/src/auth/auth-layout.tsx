/** The frame of the sign-in, sign-up, and verification screens (ADR-056). */
import { useCopy } from '@fintrack/ui';
import type { ReactNode } from 'react';
import { FEATURES } from '../lib/features.js';
import { useAppliedTheme } from '../lib/theme.js';
import { NARROW_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { LanguageChoice } from '../shell/language-choice.js';
import { AUTH_COPY } from './copy.js';

function Brand({ large }: { large: boolean }) {
  return (
    <div className="relative flex items-center gap-2.5">
      <img
        src="/favicon.svg"
        alt=""
        width={large ? 40 : 36}
        height={large ? 40 : 36}
        className="flex-none"
      />
      <span
        className={
          large
            ? 'text-[20px] leading-[29px] font-bold tracking-[-0.02em]'
            : 'text-[18px] leading-[26px] font-bold tracking-[-0.02em]'
        }
      >
        FinTrack
      </span>
    </div>
  );
}

/** What the product does, beside the form from 1024px. */
function Panel() {
  const copy = useCopy(AUTH_COPY);
  return (
    <div className="relative m-4 flex min-w-0 flex-1 flex-col justify-between gap-8 overflow-hidden rounded-sheet bg-band p-12 text-on-band">
      <span
        aria-hidden="true"
        className="absolute -top-30 -right-30 size-105 rounded-full bg-band-glow"
      />
      <span
        aria-hidden="true"
        className="absolute right-15 -bottom-40 size-90 rounded-full bg-band-glow-soft"
      />
      <Brand large />
      <div className="relative flex max-w-110 flex-col gap-5">
        <p className="text-[36px] leading-11 font-bold tracking-[-0.03em]">
          {copy.panelTitle}
        </p>
        <p className="text-[16px] leading-[26px] font-medium text-band-label">
          {copy.panelLine}
        </p>
      </div>
      <p className="relative text-caption leading-[17px] font-medium text-band-muted">
        © {new Date().getFullYear()} FinTrack
      </p>
    </div>
  );
}

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  // The panel needs the width of the old desktop.
  const narrow = useMediaQuery(NARROW_QUERY);
  const { language } = useCopy(AUTH_COPY);
  useAppliedTheme();

  return (
    <main className="flex min-h-screen bg-bg text-text">
      {narrow ? null : <Panel />}
      <div
        className={
          narrow
            ? 'flex w-full justify-center px-5 py-8'
            : 'flex w-140 flex-none items-center justify-center p-12'
        }
      >
        <div className="flex w-full max-w-100 min-w-0 flex-col gap-7">
          {narrow ? <Brand large={false} /> : null}
          <div className="flex flex-col gap-1.5">
            <h1
              className={
                narrow
                  ? 'text-h1 text-text'
                  : 'text-[28px] leading-9 font-bold tracking-[-0.025em] text-text'
              }
            >
              {title}
            </h1>
            <p className="text-body leading-[21px] text-text-muted">
              {description}
            </p>
          </div>
          {children}
          {FEATURES.languageChoice ? (
            <div className="flex justify-center">
              <LanguageChoice label={language} />
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
