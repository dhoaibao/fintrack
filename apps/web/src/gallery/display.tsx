import { AmountText, EmptyState, Skeleton } from '@fintrack/ui';
import { Search, TriangleAlert } from 'lucide-react';
import { Sample, Section } from './section.js';

const AMOUNT_SIZES = [15, 18, 20, 24, 30, 36, 40, 52, 56] as const;

// Name and detail line widths from F05 (C-Feedback.dc.html:174).
const SKELETON_ROWS = [
  ['w-[70%]', 'w-[40%]'],
  ['w-[55%]', 'w-[30%]'],
  ['w-[62%]', 'w-[45%]'],
] as const;

export function Display() {
  return (
    <>
      <Section title="Số tiền">
        {/* The largest balances are wider than a phone, so this list scrolls. */}
        <div className="flex flex-col gap-2 overflow-x-auto">
          <Sample id="amount-expense">
            <AmountText amount={105_000n} kind="expense" />
          </Sample>
          <Sample id="amount-income">
            <AmountText amount={28_000_000n} kind="income" />
          </Sample>
          <Sample id="amount-transfer">
            <AmountText amount={3_200_000n} kind="transfer" />
          </Sample>
          <Sample id="amount-negative">
            <AmountText amount={-420_000n} />
          </Sample>
          {AMOUNT_SIZES.map((size) => (
            <Sample key={size} id={`amount-size-${size}`}>
              <AmountText amount={186_400_000n} size={size} />
            </Sample>
          ))}
        </div>
      </Section>

      <Section title="Trạng thái của một vùng dữ liệu">
        {/* The states are cards, so they sit on the app background. */}
        <div className="grid gap-4 rounded-card bg-bg p-3 lg:grid-cols-2">
          <Sample id="empty-neutral">
            <EmptyState
              tone="neutral"
              icon={Search}
              title="Không tìm thấy"
              description="Không có kết quả cho “netflix tháng 9”. Thử bỏ bớt bộ lọc."
              action={{
                label: 'Xóa bộ lọc',
                onClick: () => {},
                variant: 'secondary',
              }}
            />
          </Sample>
          <Sample id="empty-danger">
            <EmptyState
              tone="danger"
              icon={TriangleAlert}
              title="Không tải được dữ liệu"
              description="Máy chủ chưa phản hồi. Dữ liệu của bạn vẫn an toàn."
              meta="Mã lỗi FT-503"
              action={{ label: 'Thử lại', onClick: () => {}, variant: 'dark' }}
            />
          </Sample>
          <Sample
            id="skeleton"
            className="rounded-card border border-border bg-surface p-5"
          >
            <div className="flex flex-col gap-4">
              <Skeleton className="h-30" />
              {SKELETON_ROWS.map(([name, detail]) => (
                <div key={name} className="flex items-center gap-3">
                  <Skeleton shape="circle" className="size-11 flex-none" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton shape="line" className={name} />
                    <Skeleton shape="line" className={detail} />
                  </div>
                </div>
              ))}
            </div>
          </Sample>
        </div>
      </Section>
    </>
  );
}
