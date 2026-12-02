import { Card } from '@fintrack/ui';
import { TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-sm bg-ink-900 text-card">
          <TrendingUp
            aria-hidden="true"
            className="size-4.5"
            strokeWidth={2.6}
          />
        </span>
        <span className="text-[19px] font-bold tracking-[-0.03em]">
          FinTrack
        </span>
      </div>
      <Card padding="lg" className="w-full max-w-[440px]">
        <div className="mb-6 flex flex-col gap-1.5">
          <h1 className="text-legacy-h2 font-bold tracking-[-0.02em]">
            {title}
          </h1>
          <p className="text-body-sm text-ink-500">{description}</p>
        </div>
        {children}
      </Card>
    </main>
  );
}
