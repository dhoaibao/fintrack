// The one column of S09 below 1024px, which S11 takes at every width.
import { useCopy } from '@fintrack/ui';
import type { ReactNode } from 'react';
import { AUTH_COPY } from './copy.js';

export function Brand({ size }: { size: 32 | 36 }) {
  const { appName } = useCopy(AUTH_COPY);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <img
        src="/favicon.svg"
        alt=""
        width={size}
        height={size}
        className="flex-none"
      />
      <span className="text-[18px] leading-[26px] font-bold tracking-[-0.02em]">
        {appName}
      </span>
    </div>
  );
}

export function AuthColumn({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen justify-center bg-bg px-5 py-8 text-text">
      <div className="flex w-full max-w-100 min-w-0 flex-col gap-7">
        <Brand size={36} />
        {children}
      </div>
    </main>
  );
}
