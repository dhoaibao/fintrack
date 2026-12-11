/** The header of /goals, which stands from loading to loaded (ADR-052). */
import { Button, useCopy } from '@fintrack/ui';
import { Plus, Search } from 'lucide-react';
import { NARROW_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { BellButton } from '../notifications/bell.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { useShell } from '../shell/shell-context.js';
import { GOALS_COPY, GOALS_PAGE } from './copy.js';
import { ACTION_COPY } from './form-copy.js';

export function GoalsHeader({
  phone,
  line,
  create,
}: {
  phone: boolean;
  /** The line under the title; empty until the goals are read. */
  line: string;
  /** Null for a member; off until the goals say what there is. */
  create: { onCreate?: () => void } | null;
}) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const shell = useShell();
  const narrow = useMediaQuery(NARROW_QUERY);

  if (phone) {
    return (
      <header className="flex items-end justify-between gap-3">
        <h1 className="min-w-0 text-[24px] leading-[30px] font-bold tracking-[-0.025em] text-text">
          {copy.phoneTitle}
        </h1>
        <div className="flex flex-none gap-2">
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label={page.search}
            onClick={shell.openSearch}
            className="[&_svg]:size-[17px]"
          >
            <Search aria-hidden="true" strokeWidth={2} />
          </Button>
          <BellButton unread={shell.unread} onClick={shell.openNotifications} />
          {create ? (
            <Button
              size="icon-lg"
              aria-label={actionCopy.create}
              disabled={!create.onCreate}
              onClick={create.onCreate}
              className="[&_svg]:size-[17px]"
            >
              <Plus aria-hidden="true" strokeWidth={2.2} />
            </Button>
          ) : null}
        </div>
      </header>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1 text-text">{copy.title}</h1>
        <p className="min-h-5 text-body text-text-muted">{line}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {narrow ? <AddTransactionButton /> : null}
        {create ? (
          <Button disabled={!create.onCreate} onClick={create.onCreate}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {actionCopy.create}
          </Button>
        ) : null}
      </div>
    </header>
  );
}
