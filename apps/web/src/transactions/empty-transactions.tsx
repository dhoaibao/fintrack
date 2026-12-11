/** A month, or a book, without a row, as S03-TxEmpty draws it (ADR-049). */
import { Button, Card, defineCopy, useCopy } from '@fintrack/ui';
import { ArrowLeftRight, Plus, ScanLine, Sparkle } from 'lucide-react';
import { useTransactionModal } from './add-transaction-context.js';
import { EMPTY_COPY } from './copy.js';

// Sentences as quick add reads them, in either language (ADR-091).
const SAMPLE_PROMPTS = defineCopy(
  ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua'],
  ['salary 28m vcb', 'fuel 80k', 'electricity 1.25m yesterday'],
);

export function EmptyTransactions() {
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const copy = useCopy(EMPTY_COPY);
  const samples = useCopy(SAMPLE_PROMPTS);

  return (
    <Card padding="none" className="flex min-w-0 flex-col p-4 md:p-6">
      <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
        <span className="flex size-13 items-center justify-center rounded-card bg-primary-soft text-primary">
          <ArrowLeftRight
            aria-hidden="true"
            className="size-6"
            strokeWidth={2}
          />
        </span>
        <h2 className="text-[16px] leading-[23px] font-semibold text-text">
          {copy.title}
        </h2>
        <p className="max-w-90 text-small leading-5 text-text-muted">
          {copy.lead}
          <span className="max-md:hidden"> {copy.orForm}</span>
        </p>
        <Button onClick={() => openAddTransaction()} className="max-md:h-11">
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {copy.add}
        </Button>
      </div>

      <div className="flex flex-col items-center gap-3 pb-2 md:pb-6">
        <button
          type="button"
          onClick={() => openQuickAdd()}
          className="flex h-12 w-full max-w-105 cursor-pointer items-center gap-2.5 rounded-[12px] border border-primary bg-surface px-3.5 text-left text-body text-text-muted shadow-halo-field outline-hidden focus-visible:shadow-halo-button"
        >
          <Sparkle
            aria-hidden="true"
            className="size-4.5 shrink-0"
            strokeWidth={2}
          />
          <span className="min-w-0 flex-1 truncate">{copy.tryIt}</span>
        </button>

        <div
          role="group"
          aria-label={copy.samples}
          className="flex flex-wrap justify-center gap-1.5 max-md:gap-y-4"
        >
          {samples.map((sample) => (
            // A chip in look; it opens quick add and stays unpressed.
            <button
              key={sample}
              type="button"
              onClick={() => openQuickAdd(sample)}
              className="relative inline-flex h-7.5 cursor-pointer items-center rounded-full border border-border bg-surface px-3 text-caption font-semibold whitespace-nowrap text-text-2 outline-hidden focus-visible:shadow-halo-button max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Statement import comes later, so it is no control yet. */}
        <p className="flex flex-wrap items-center justify-center gap-2 text-small text-text-muted">
          <ScanLine
            aria-hidden="true"
            className="size-[15px] shrink-0"
            strokeWidth={2}
          />
          {copy.importStatement}
          <span className="inline-flex h-5 items-center rounded-badge bg-surface-2 px-2 text-caption font-semibold text-text-2">
            {copy.comingSoon}
          </span>
        </p>
      </div>
    </Card>
  );
}
