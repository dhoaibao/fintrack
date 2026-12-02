/** S06 before it is built. */
import { EmptyState } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import { CreditCard } from 'lucide-react';
import { GoalsSectionSwitch } from '../goals/section-switch.js';

export function ComingSoonPage() {
  const navigate = useNavigate();

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 px-1">
        <h1 className="text-legacy-h1 font-bold tracking-[-0.03em]">Nợ</h1>
      </div>

      <GoalsSectionSwitch current="debts" />

      <EmptyState
        tone="brand"
        icon={CreditCard}
        title="Theo dõi khoản nợ mở ở giai đoạn 3"
        description="Thẻ tín dụng, khoản vay và lịch trả nợ sẽ được bổ sung trong giai đoạn lập kế hoạch tài chính."
        meta="Giai đoạn 3 · Kế hoạch tài chính"
        action={{
          label: 'Về giao dịch',
          variant: 'secondary',
          onClick: () => {
            void navigate({ to: '/transactions' });
          },
        }}
      />
    </section>
  );
}
