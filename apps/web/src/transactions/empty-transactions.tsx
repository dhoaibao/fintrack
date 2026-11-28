import { Button } from '@fintrack/ui';
import { Plus, ScanLine, Sparkles } from 'lucide-react';
import { useTransactionModal } from './add-transaction-context.js';

const SAMPLE_PROMPTS = [
  'lương 28tr vcb',
  'xăng 80k',
  'điện 1tr25 hôm qua',
] as const;

export function EmptyTransactions() {
  const { openAddTransaction } = useTransactionModal();

  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col items-center px-2 pt-4 pb-2 text-center lg:pt-8">
      {/* S-Empty-Mobile.dc.html:17 */}
      <span className="flex size-24 items-center justify-center rounded-full bg-brand-100">
        <span className="flex size-14 items-center justify-center rounded-full bg-card text-primary">
          <Plus aria-hidden="true" className="size-6.5" strokeWidth={2} />
        </span>
      </span>

      <h2 className="mt-3 text-[20px] leading-7 font-semibold tracking-[-0.02em] text-ink-900">
        Chưa có giao dịch nào
      </h2>
      <p className="mt-2 max-w-[340px] text-body-sm leading-[21px] text-ink-600">
        Gõ như nhắn tin, AI tự tách số tiền, danh mục và ví. Hoặc nhập sao kê để
        có ngay lịch sử 3 tháng.
      </p>

      <div className="mt-5 flex w-full flex-col gap-2.5">
        <Button
          variant="primary"
          size="md"
          onClick={() => openAddTransaction()}
          className="w-full font-bold"
        >
          <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
          Thêm giao dịch
        </Button>

        {/* AI quick-add preview pill: disabled until Phase 2 */}
        <button
          type="button"
          disabled
          className="flex h-14 w-full cursor-not-allowed items-center gap-2.5 rounded-full bg-card pr-2.5 pl-[18px] text-left text-body font-medium text-ink-500 opacity-75 ring-2 ring-brand-600/35"
        >
          <Sparkles
            aria-hidden="true"
            className="size-4.5 shrink-0 text-primary"
            strokeWidth={2}
          />
          <span className="min-w-0 flex-1 truncate">Gõ thử: cf 35k momo</span>
          <span className="inline-flex h-8 shrink-0 items-center rounded-full bg-ink-100 px-3 text-caption font-semibold text-ink-600">
            Giai đoạn 2
          </span>
        </button>

        {/* Statement import preview button: disabled until Phase 2 */}
        <button
          type="button"
          disabled
          className="inline-flex h-[52px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-card px-5 text-body font-bold text-ink-900 opacity-65"
        >
          <ScanLine
            aria-hidden="true"
            className="size-4.5 shrink-0"
            strokeWidth={2.4}
          />
          <span>Nhập sao kê ngân hàng</span>
          <span className="inline-flex h-6 items-center rounded-full bg-ink-100 px-2.5 text-caption font-semibold text-ink-600">
            Giai đoạn 2
          </span>
        </button>
      </div>

      <div
        aria-label="Câu mẫu cho nhập nhanh AI ở giai đoạn 2"
        className="mt-3 flex flex-wrap justify-center gap-2"
      >
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled
            className="inline-flex h-11 cursor-not-allowed items-center rounded-full bg-card px-4 text-small font-semibold text-ink-500 opacity-75"
          >
            {sample}
          </button>
        ))}
      </div>
    </div>
  );
}
