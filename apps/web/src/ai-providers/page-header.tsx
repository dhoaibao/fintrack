/** The header of S07, which stands in every state of the screen (ADR-054). */
import { Button } from '@fintrack/ui';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { NARROW_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { SearchField } from '../shell/search-field.js';
import { PAGE } from './copy.js';

export interface AddProvider {
  disabled: boolean;
  /** The list holds all that a workspace can have. */
  full: boolean;
  onAdd: () => void;
}

export function AiHeader({
  phone,
  line,
  add,
  onBack,
}: {
  phone: boolean;
  line: string;
  add: AddProvider;
  onBack: () => void;
}) {
  // Below the old wide layout, the screen keeps the add of a transaction.
  const narrow = useMediaQuery(NARROW_QUERY);
  if (phone) {
    return (
      <header className="flex items-center gap-2.5">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={PAGE.back}
          onClick={onBack}
          className="shrink-0 [&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-[17px] leading-6 font-bold text-text">
          {PAGE.title}
        </h1>
        <Button
          size="icon-lg"
          aria-label={PAGE.add}
          title={add.full ? PAGE.fullList : undefined}
          disabled={add.disabled}
          onClick={add.onAdd}
          className="shrink-0 [&_svg]:size-[17px]"
        >
          <Plus aria-hidden="true" strokeWidth={2.2} />
        </Button>
      </header>
    );
  }
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-1.5 text-small leading-[19px] text-text-muted">
          <span>{PAGE.settings}</span>
          <ChevronRight aria-hidden="true" className="size-3.5 flex-none" />
          <span className="font-semibold text-text-2">{PAGE.title}</span>
        </div>
        <h1 className="text-h1 text-text">{PAGE.title}</h1>
        <p className="text-body text-text-muted">{line}</p>
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <SearchField />
          {narrow ? <AddTransactionButton /> : null}
          <Button disabled={add.disabled} onClick={add.onAdd}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {PAGE.add}
          </Button>
        </div>
        {add.full ? (
          <span className="text-caption font-medium text-text-muted">
            {PAGE.fullList}
          </span>
        ) : null}
      </div>
    </header>
  );
}
