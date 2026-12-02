import {
  FIFTY_THIRTY_TWENTY_DEFAULTS,
  JAR_DEFAULTS,
  allocate,
  formatVnd,
  type BudgetMethod,
  type BudgetView,
} from '@fintrack/shared';
import { Button, Card, MoneyInput, cn } from '@fintrack/ui';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { setupBudget } from '../lib/api.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import {
  METHOD_COPY,
  METHOD_ORDER,
  SEGMENT_COLORS,
  dayLabel,
  shareLabel,
} from './copy.js';
import { useBudgetWrite } from './queries.js';

/** The day of that instant in the workspace timezone, not in UTC. */
function localDay(occurredAt: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(
    new Date(occurredAt),
  );
}

const METHOD_DEFAULTS: Record<
  BudgetMethod,
  readonly { name: string; shareBps: number }[]
> = {
  jars: JAR_DEFAULTS,
  fifty_thirty_twenty: FIFTY_THIRTY_TWENTY_DEFAULTS,
  envelopes: [],
  zero_based: [],
};

/**
 * S08: the workspace has no plan yet, so it picks a method and the income the
 * plan is built on. The income always accepts a typed amount, and the split is
 * shown before anything is saved.
 */
export function SetupScreen({
  workspaceId,
  view,
}: {
  workspaceId: string;
  view: BudgetView;
}) {
  const timezone = useActiveWorkspace().timezone;
  const suggestion = view.salarySuggestion;
  const [method, setMethod] = useState<BudgetMethod>('jars');
  const [income, setIncome] = useState<bigint | null>(
    suggestion?.amount ?? null,
  );
  const [startDay, setStartDay] = useState('1');
  const { run, pending, error } = useBudgetWrite(workspaceId);

  const defaults = METHOD_DEFAULTS[method];
  const shares = defaults.map((bucket) => bucket.shareBps);
  const parts =
    income !== null && shares.length > 0 ? allocate(income, shares) : [];
  const day = Number(startDay);
  const dayIsValid = Number.isInteger(day) && day >= 1 && day <= 28;
  const canSave = income !== null && income > 0n && dayIsValid && !pending;

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-col gap-1 px-1">
        <h1 className="text-legacy-h1 font-bold tracking-[-0.03em]">
          Ngân sách
        </h1>
        <p className="text-body-sm text-ink-600">
          Chọn cách chia thu nhập. Bạn đổi được bất kỳ lúc nào, dữ liệu chi tiêu
          giữ nguyên.
        </p>
      </div>

      <Card className="flex flex-col gap-3 p-5 lg:flex-row lg:items-center lg:gap-6 lg:p-6">
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-legacy-body font-semibold">
            Thu nhập mỗi tháng
          </span>
          <span className="text-body-sm text-ink-600">
            {suggestion
              ? `Lấy từ lương ghi nhận ngày ${dayLabel(localDay(suggestion.occurredAt, timezone))}. Sửa nếu thu nhập thay đổi.`
              : 'Chưa có giao dịch lương nào. Nhập thu nhập bạn dùng để lập kế hoạch.'}
          </span>
        </div>
        <div className="lg:w-[320px]">
          <MoneyInput
            label="Số tiền"
            kind="income"
            value={income}
            onValueChange={(value) => setIncome(value)}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-4 lg:gap-4">
        {METHOD_ORDER.map((item) => {
          const copy = METHOD_COPY[item];
          const selected = item === method;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setMethod(item)}
              aria-pressed={selected}
              className={cn(
                // 28px: the card radius of the canvas (--radius-xl).
                'flex min-h-28 cursor-pointer flex-col gap-3 rounded-xl p-5 text-left outline-hidden focus-visible:shadow-button-ring',
                selected
                  ? 'bg-brand-100 shadow-[inset_0_0_0_2px_var(--color-brand-600)]'
                  : 'bg-card hover:bg-ink-50',
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex-1 text-legacy-body font-semibold">
                  {copy.name}
                </span>
                <span
                  className={cn(
                    'size-5 rounded-full border-2',
                    selected
                      ? 'border-[7px] border-brand-600'
                      : 'border-ink-300',
                  )}
                />
              </div>
              {item === 'jars' ? (
                <span className="inline-flex h-6 w-fit items-center rounded-full bg-brand-600 px-3 text-caption font-bold text-card">
                  Khuyên dùng
                </span>
              ) : null}
              <p className="text-body-sm text-ink-700">{copy.description}</p>
              <div className="flex h-2.5 gap-[3px]">
                {copy.segments.map((segment, index) => (
                  <span
                    key={index}
                    className={cn(
                      'rounded-[4px]',
                      SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    )}
                    style={{ flex: `${segment} 1 0` }}
                  />
                ))}
              </div>
              <p className="text-small text-ink-600">
                <span className="font-semibold text-ink-700">Hợp với: </span>
                {copy.forWhom}
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 px-1 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-h3 font-semibold tracking-[-0.02em]">
            {income !== null && parts.length > 0
              ? `Xem trước · ${METHOD_COPY[method].name} với ${formatVnd(income)} ₫`
              : `Xem trước · ${METHOD_COPY[method].name}`}
          </h2>
          <p className="text-body-sm text-ink-600">
            Sửa tỉ lệ và hạn mức sau khi bắt đầu.
          </p>
        </div>
        <label
          htmlFor="budget-start-day"
          className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
        >
          Ngày bắt đầu kỳ
          <input
            id="budget-start-day"
            type="number"
            min={1}
            max={28}
            value={startDay}
            onChange={(event) => setStartDay(event.target.value)}
            className="h-11 w-24 rounded-md border-2 border-input bg-card px-3 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
          />
        </label>
      </div>

      {parts.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6 lg:gap-4">
          {defaults.map((bucket, index) => (
            <div
              key={bucket.name}
              className="flex flex-col gap-2 rounded-2xl bg-card p-4"
            >
              <span
                className={cn(
                  'h-1.5 w-8 rounded-full',
                  SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                )}
              />
              <span className="text-body-sm font-semibold">
                {bucket.name}{' '}
                <span className="text-brand-700">
                  {shareLabel(bucket.shareBps)}
                </span>
              </span>
              <span className="text-h3 font-bold tracking-[-0.02em] whitespace-nowrap">
                {formatVnd(parts[index]!)} ₫
              </span>
              <span className="text-caption font-semibold text-ink-600">
                mỗi tháng
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-legacy-body font-semibold">
            {method === 'envelopes'
              ? 'Mỗi phong bì nhận một hạn mức riêng'
              : 'Chia từng đồng tới khi còn 0 ₫ chưa phân bổ'}
          </span>
          <span className="text-body-sm text-ink-600">
            {income !== null
              ? `${formatVnd(income)} ₫ chưa được phân bổ. Thêm phong bì và hạn mức ở màn ngân sách sau khi bắt đầu.`
              : 'Nhập thu nhập để xem số tiền cần phân bổ.'}
          </span>
        </Card>
      )}

      {!dayIsValid ? (
        <p
          className="px-1 text-small font-semibold text-danger-fg"
          role="alert"
        >
          Ngày bắt đầu kỳ phải từ 1 đến 28 để tháng nào cũng có ngày đó.
        </p>
      ) : null}
      {error ? (
        <p
          className="px-1 text-small font-semibold text-danger-fg"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-2 z-10 rounded-full bg-background/95 p-1 backdrop-blur lg:static lg:bg-transparent lg:p-0 lg:flex lg:justify-end">
        <Button
          size="lg"
          className="w-full lg:w-auto"
          loading={pending}
          disabled={!canSave}
          onClick={() => {
            if (income === null) return;
            void run(() =>
              setupBudget(workspaceId, { method, income, startDay: day }),
            );
          }}
        >
          <Check className="size-4.5" aria-hidden="true" />
          Bắt đầu với {METHOD_COPY[method].name}
        </Button>
      </div>
    </section>
  );
}
