import { Button } from '@fintrack/ui';
import { Plus } from 'lucide-react';
import { usePendingAddToast } from '../shell/use-pending-add-toast.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';

export function TransactionsPage() {
  const showPendingAddToast = usePendingAddToast();

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 px-1">
        <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-h1">
          Giao dịch
        </h1>
        <Button
          variant="primary"
          size="md"
          onClick={showPendingAddToast}
          className="hidden h-11 px-5 font-bold lg:inline-flex"
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />
          Thêm giao dịch
        </Button>
      </div>

      <EmptyTransactions />
    </section>
  );
}
