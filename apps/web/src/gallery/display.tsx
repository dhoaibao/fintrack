import { AmountText, Card, EmptyState, Skeleton } from '@fintrack/ui';
import { Plus, Search, TriangleAlert } from 'lucide-react';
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
      <Section title="Thẻ">
        {/* On the app background, where cards live in the product. Copy and
            amounts are F03's (C-Cards.dc.html:26-67). */}
        <div className="grid gap-4 rounded-lg bg-ink-bg p-3 sm:grid-cols-2">
          <Sample id="card-hero" className="sm:col-span-2">
            {/* Padding: 22px by 20px on a phone (S-Overview-Mobile.dc.html:24),
                32px by 36px on F03 (C-Cards.dc.html:26). */}
            <Card
              tone="hero"
              className="flex flex-col gap-2 px-5 py-[22px] sm:px-9 sm:py-8"
            >
              <span className="text-legacy-body font-semibold text-hero-label">
                Tổng tài sản
              </span>
              {/* 36px on a phone (S-Overview-Mobile.dc.html:26). */}
              <AmountText
                amount={186_400_000n}
                size={36}
                currencyTone="hero"
                className="sm:hidden"
              />
              <AmountText
                amount={186_400_000n}
                size={56}
                currencyTone="hero"
                className="max-sm:hidden"
              />
            </Card>
          </Sample>
          <Sample id="card-income">
            <Card tone="income" className="flex flex-col gap-2">
              <span className="text-body-sm font-bold text-success-fg">
                Thu tháng 11
              </span>
              <AmountText
                amount={32_000_000n}
                size={30}
                currencyTone="income"
              />
              <span className="text-small font-semibold text-success-fg">
                Lương 28 tr · Freelance 2,5 tr
              </span>
            </Card>
          </Sample>
          <Sample id="card-expense">
            <Card className="flex flex-col gap-2">
              <span className="text-body-sm font-bold text-ink-600">
                Chi tháng 11
              </span>
              <AmountText amount={17_440_000n} size={30} />
              <span className="text-small font-semibold text-ink-500">
                55% thu nhập · còn 4 ngày
              </span>
            </Card>
          </Sample>
        </div>
      </Section>

      <Section title="Số tiền">
        {/* 52px and 56px are desktop balances (S-Overview-Desktop.dc.html:33,
            C-Cards.dc.html:32), wider than a phone, so this list scrolls. */}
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
        {/* The states are white cards, so they sit on the app background. */}
        <div className="grid gap-4 rounded-lg bg-ink-bg p-3 lg:grid-cols-2">
          <Sample id="empty-brand">
            <EmptyState
              icon={Plus}
              title="Chưa có giao dịch"
              description="Gõ “cf 35k” hoặc nhập sao kê ngân hàng để bắt đầu."
              action={{ label: 'Thêm giao dịch đầu tiên', onClick: () => {} }}
            />
          </Sample>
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
          <Sample id="skeleton" className="rounded-xl bg-card p-6">
            <div className="flex flex-col gap-4">
              {/* 120px: C-Feedback.dc.html:132. */}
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
