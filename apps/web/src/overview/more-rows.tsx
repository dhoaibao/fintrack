/** "Xem thêm" on a phone: summary rows that open in place (mobile:78-89). */
import { cn } from '@fintrack/ui';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { OVERVIEW_COPY } from './copy.js';

export interface MoreRow {
  id: string;
  title: string;
  Icon: LucideIcon;
  tint: string;
  /** One line about the block, and its figure at the end of the row. */
  summary: string;
  value: string;
  /** A small picture under the row, such as the bar of the categories. */
  extra?: ReactNode;
  /** Open whatever the user did, so that "Thử lại" is in reach. */
  failed: boolean;
  body: ReactNode;
}

function Row({ row }: { row: MoreRow }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const expanded = open || row.failed;

  return (
    <li className="flex flex-col gap-2.5 border-b-2 border-ink-100 py-4 last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? bodyId : undefined}
        onClick={() => setOpen(!expanded)}
        className="flex min-h-11 w-full cursor-pointer flex-col gap-2.5 rounded-md text-left outline-hidden focus-visible:shadow-button-ring"
      >
        <span className="flex w-full items-center gap-3">
          <span
            className={cn(
              'flex size-11 flex-none items-center justify-center rounded-full',
              row.tint,
            )}
          >
            <row.Icon aria-hidden="true" className="size-5" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-legacy-body font-semibold text-ink-900">
              {row.title}
            </span>
            <span className="truncate text-small text-ink-600">
              {row.summary}
            </span>
          </span>
          <span className="text-legacy-body font-semibold whitespace-nowrap text-ink-900 tabular-nums">
            {row.value}
          </span>
          <ChevronRight
            aria-hidden="true"
            className={cn(
              'size-[18px] flex-none text-ink-500',
              expanded && 'rotate-90',
            )}
            strokeWidth={2.4}
          />
        </span>
        {expanded ? null : row.extra}
      </button>
      {expanded ? <div id={bodyId}>{row.body}</div> : null}
    </li>
  );
}

export function MoreRows({ rows }: { rows: readonly MoreRow[] }) {
  return (
    <section aria-label={OVERVIEW_COPY.more} className="flex flex-col gap-3">
      <h2 className="px-1 text-h3 font-bold tracking-[-0.02em] text-ink-900">
        {OVERVIEW_COPY.more}
      </h2>
      <ul className="flex flex-col rounded-xl bg-card px-4">
        {rows.map((row) => (
          <Row key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}
