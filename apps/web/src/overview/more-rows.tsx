/** "Xem thêm" on a phone: summary rows that open in place. */
import { Card, cn, useCopy } from '@fintrack/ui';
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
    <li className="flex flex-col gap-2.5 border-t border-border py-3 first:border-t-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? bodyId : undefined}
        onClick={() => setOpen(!expanded)}
        className="flex min-h-11 w-full cursor-pointer flex-col gap-2.5 rounded-control text-left outline-hidden focus-visible:shadow-halo-button"
      >
        <span className="flex w-full items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-9 flex-none items-center justify-center rounded-icon',
              row.tint,
            )}
          >
            <row.Icon className="size-[17px]" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body font-semibold text-text">
              {row.title}
            </span>
            <span className="line-clamp-2 text-caption font-medium text-text-muted">
              {row.summary}
            </span>
          </span>
          <span className="text-body font-semibold whitespace-nowrap text-text tabular-nums">
            {row.value}
          </span>
          <ChevronRight
            aria-hidden="true"
            className={cn(
              'size-4 flex-none text-text-muted',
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
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <section aria-label={copy.more} className="flex flex-col gap-2.5">
      <h2 className="px-1 text-h2 text-text">{copy.more}</h2>
      <Card className="p-0 px-4">
        <ul className="flex flex-col">
          {rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ul>
      </Card>
    </section>
  );
}
