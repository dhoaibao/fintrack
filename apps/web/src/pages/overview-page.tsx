import { Button } from '@fintrack/ui';
import { Plus } from 'lucide-react';
import { authClient } from '../lib/auth-client.js';
import { usePendingAddToast } from '../shell/use-pending-add-toast.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';

export function OverviewPage() {
  const { data: session } = authClient.useSession();
  const showPendingAddToast = usePendingAddToast();
  const displayName = session?.user?.name?.trim() || 'bạn';
  const todayLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="flex flex-col gap-0.5">
          <span className="text-body-sm font-semibold text-ink-600">
            {todayLabel}
          </span>
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-h1">
            Xin chào, {displayName}
          </h1>
        </div>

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
