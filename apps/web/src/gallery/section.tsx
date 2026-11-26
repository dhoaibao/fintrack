import { Card } from '@fintrack/ui';
import type { ReactNode } from 'react';

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-h3 font-bold">{title}</h2>
      <Card className="flex flex-col gap-5">{children}</Card>
    </section>
  );
}

/** One component state, addressable by its data-gallery id. */
export function Sample({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-gallery={id} className={className}>
      {children}
    </div>
  );
}
