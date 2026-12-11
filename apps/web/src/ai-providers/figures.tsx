/**
 * The figures of the month: three cards from 768px, one card of three columns
 * on a phone (ADR-024, ADR-054).
 */
import type { QuickAddFigures } from '@fintrack/shared';
import { Card, cn, Skeleton, useCopy, useLanguage } from '@fintrack/ui';
import { describeCompactFigures, describeFigures, LIST } from './copy.js';

const GRID = 'grid grid-cols-3 gap-3';

export function FigureCards({
  figures,
  phone,
}: {
  figures: QuickAddFigures;
  phone: boolean;
}) {
  const language = useLanguage();
  const name = LIST[language].figures;
  if (phone) {
    const { title, columns } = describeCompactFigures(figures, language);
    return (
      <section aria-label={name}>
        <Card padding="none" className="flex flex-col gap-2.5 p-4">
          <h2 className="text-small leading-[19px] font-semibold text-text-2">
            {title}
          </h2>
          <div className={GRID}>
            {columns.map((column, index) => (
              <div
                key={column.title}
                className={cn(
                  'flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]',
                  index > 0 && 'border-l border-border pl-3',
                )}
              >
                <h3 className="text-caption leading-[17px] font-medium text-text-muted">
                  {column.title}
                </h3>
                <p className="text-[18px] leading-[26px] font-bold tracking-[-0.02em] tabular-nums">
                  {column.value}
                </p>
                <p className="text-[11px] leading-4 font-medium text-text-muted">
                  {column.note}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </section>
    );
  }
  return (
    <section aria-label={name} className={GRID}>
      {describeFigures(figures, language).map(({ title, value, note }) => (
        <Card
          key={title}
          padding="none"
          className="flex min-w-0 flex-col p-4 [overflow-wrap:anywhere]"
        >
          <h2 className="text-small leading-[19px] text-text-muted">{title}</h2>
          <p className="mt-1.5 text-amount tabular-nums">{value}</p>
          <p className="text-caption leading-[17px] font-medium text-text-muted">
            {note}
          </p>
        </Card>
      ))}
    </section>
  );
}

export function FiguresLoading({ phone }: { phone: boolean }) {
  const copy = useCopy(LIST);
  return (
    <div
      role="status"
      aria-label={copy.figuresLoading}
      className={phone ? 'flex flex-col' : GRID}
    >
      {phone ? (
        <Skeleton className="h-32 w-full rounded-card" />
      ) : (
        [0, 1, 2].map((card) => (
          <Skeleton key={card} className="h-27 w-full rounded-card" />
        ))
      )}
    </div>
  );
}
