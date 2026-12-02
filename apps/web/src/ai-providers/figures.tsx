/**
 * The figures of the month: three cards as S-AI-Desktop.dc.html:35-36 draws
 * them, which a phone stacks (ADR-024).
 */
import type { QuickAddFigures } from '@fintrack/shared';
import { Skeleton } from '@fintrack/ui';
import { describeFigures } from './copy.js';

const GRID = 'grid gap-3.5 lg:grid-cols-3 lg:gap-5';

export function FigureCards({ figures }: { figures: QuickAddFigures }) {
  return (
    <section aria-label="Số liệu trong tháng" className={GRID}>
      {describeFigures(figures).map(({ title, value, note }) => (
        <div
          key={title}
          className="flex min-w-0 flex-col gap-1 rounded-lg bg-card px-[22px] py-5 break-words"
        >
          <h3 className="text-body-sm font-semibold text-ink-500">{title}</h3>
          <p className="text-legacy-h2 font-semibold tracking-[-0.02em]">
            {value}
          </p>
          <p className="text-small text-ink-500">{note}</p>
        </div>
      ))}
    </section>
  );
}

export function FiguresLoading() {
  return (
    <div role="status" aria-label="Đang tải số liệu" className={GRID}>
      <Skeleton className="h-30 w-full rounded-lg" />
      <Skeleton className="h-30 w-full rounded-lg" />
      <Skeleton className="h-30 w-full rounded-lg" />
    </div>
  );
}
