/** A month, or a book, without a row, as S03-TxEmpty draws it (ADR-049). */
import { Button, Card, RedesignScope } from '@fintrack/ui';
import { ArrowLeftRight, Plus, ScanLine, Sparkle } from 'lucide-react';
import { useTransactionModal } from './add-transaction-context.js';

const SAMPLE_PROMPTS = [
  'lương 28tr vcb',
  'xăng 80k',
  'điện 1tr25 hôm qua',
] as const;

export function EmptyTransactions() {
  const { openAddTransaction, openQuickAdd } = useTransactionModal();

  return (
    <RedesignScope>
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
            Chưa có giao dịch nào
          </h2>
          <p className="max-w-90 text-small leading-5 text-text-muted">
            Gõ như nhắn tin, AI tự tách số tiền, danh mục và ví.
            <span className="max-md:hidden">
              {' '}
              Hoặc thêm từng giao dịch bằng biểu mẫu.
            </span>
          </p>
          <Button onClick={() => openAddTransaction()} className="max-md:h-11">
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            Thêm giao dịch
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
            <span className="min-w-0 flex-1 truncate">Gõ thử: cf 35k momo</span>
          </button>

          <div
            role="group"
            aria-label="Câu mẫu cho nhập nhanh"
            className="flex flex-wrap justify-center gap-1.5 max-md:gap-y-4"
          >
            {SAMPLE_PROMPTS.map((sample) => (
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
            Nhập sao kê ngân hàng
            <span className="inline-flex h-5 items-center rounded-badge bg-surface-2 px-2 text-caption font-semibold text-text-2">
              Sắp có
            </span>
          </p>
        </div>
      </Card>
    </RedesignScope>
  );
}
