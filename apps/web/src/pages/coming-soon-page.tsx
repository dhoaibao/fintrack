import { cn, EmptyState } from '@fintrack/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { CircleDot, CreditCard, PieChart } from 'lucide-react';

type ComingSoonKind = 'budget' | 'goals' | 'debts';

const CONTENT: Record<
  ComingSoonKind,
  {
    heading: string;
    title: string;
    description: string;
    icon: typeof PieChart;
  }
> = {
  budget: {
    heading: 'Ngân sách',
    title: 'Tính năng ngân sách mở ở giai đoạn 3',
    description:
      'Bạn sẽ chọn phương pháp 6 chiếc lọ, 50/30/20, phong bì hoặc zero-based sau khi hoàn tất phần ghi chép giao dịch.',
    icon: PieChart,
  },
  goals: {
    heading: 'Mục tiêu & quỹ',
    title: 'Mục tiêu tiết kiệm mở ở giai đoạn 3',
    description:
      'Quỹ dự phòng và các mục tiêu tích lũy tự động sẽ có mặt sau giai đoạn ghi chép thu chi.',
    icon: CircleDot,
  },
  debts: {
    heading: 'Nợ',
    title: 'Theo dõi khoản nợ mở ở giai đoạn 3',
    description:
      'Thẻ tín dụng, khoản vay và lịch trả nợ sẽ được bổ sung trong giai đoạn lập kế hoạch tài chính.',
    icon: CreditCard,
  },
};

export function ComingSoonPage({ kind }: { kind: ComingSoonKind }) {
  const navigate = useNavigate();
  const copy = CONTENT[kind];
  const showGoalsSwitch = kind === 'goals' || kind === 'debts';

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 px-1">
        <h1 className="text-h1 font-bold tracking-[-0.03em]">{copy.heading}</h1>
      </div>

      {showGoalsSwitch ? (
        <div className="flex lg:hidden">
          <div className="inline-flex gap-1 rounded-full bg-card p-1">
            <Link
              to="/goals"
              className={cn(
                'inline-flex h-11 items-center rounded-full px-4 text-body-sm font-semibold whitespace-nowrap',
                kind === 'goals'
                  ? 'bg-ink-900 text-card'
                  : 'text-ink-600 hover:text-ink-900',
              )}
            >
              Mục tiêu &amp; quỹ
            </Link>
            <Link
              to="/debts"
              className={cn(
                'inline-flex h-11 items-center rounded-full px-4 text-body-sm font-semibold whitespace-nowrap',
                kind === 'debts'
                  ? 'bg-ink-900 text-card'
                  : 'text-ink-600 hover:text-ink-900',
              )}
            >
              Nợ
            </Link>
          </div>
        </div>
      ) : null}

      <EmptyState
        tone="brand"
        icon={copy.icon}
        title={copy.title}
        description={copy.description}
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
