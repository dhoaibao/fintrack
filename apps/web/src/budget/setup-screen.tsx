import {
  FIFTY_THIRTY_TWENTY_DEFAULTS,
  JAR_DEFAULTS,
  allocate,
  formatVnd,
  type BudgetMethod,
  type BudgetView,
} from '@fintrack/shared';
import { AmountText, Button, Card, Input, MoneyInput, cn } from '@fintrack/ui';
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
import type { BudgetWrite } from './queries.js';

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

const NOTICE = 'rounded-control px-3.5 py-2.5 text-small font-medium';

/**
 * What S08 holds while the workspace has no plan: the method, the income, and
 * the start day. The page keeps it, as its header holds the start button.
 */
export function useSetup(view: BudgetView | undefined) {
  const [method, setMethod] = useState<BudgetMethod>('jars');
  // Undefined until something is typed, so that the suggestion stands.
  const [typed, setIncome] = useState<bigint | null | undefined>(undefined);
  const [startDay, setStartDay] = useState('1');
  const income =
    typed === undefined ? (view?.salarySuggestion?.amount ?? null) : typed;
  const day = Number(startDay);
  const dayIsValid = Number.isInteger(day) && day >= 1 && day <= 28;
  return {
    method,
    setMethod,
    income,
    setIncome,
    startDay,
    setStartDay,
    day,
    dayIsValid,
  };
}

export type Setup = ReturnType<typeof useSetup>;

/** "Bắt đầu với …": in the header from 768px, full width on a phone. */
export function StartButton({
  workspaceId,
  setup,
  write,
  phone,
}: {
  workspaceId: string;
  setup: Setup;
  write: BudgetWrite;
  phone: boolean;
}) {
  const { method, income, day, dayIsValid } = setup;
  return (
    <Button
      size={phone ? 'lg' : 'md'}
      className={phone ? 'w-full shadow-overlay' : undefined}
      loading={write.pending}
      disabled={income === null || income <= 0n || !dayIsValid || write.pending}
      onClick={() => {
        if (income === null) return;
        void write.run(() =>
          setupBudget(workspaceId, { method, income, startDay: day }),
        );
      }}
    >
      Bắt đầu với {METHOD_COPY[method].name}
    </Button>
  );
}

/**
 * S08: the workspace has no plan yet, so it picks a method and the income the
 * plan is built on. The income always accepts a typed amount, and the split is
 * shown before anything is saved.
 */
export function SetupBody({
  view,
  setup,
  error,
}: {
  view: BudgetView;
  setup: Setup;
  error: string | null;
}) {
  const timezone = useActiveWorkspace().timezone;
  const suggestion = view.salarySuggestion;
  const { method, setMethod, income, setIncome, startDay, setStartDay } = setup;
  const defaults = METHOD_DEFAULTS[method];
  const shares = defaults.map((bucket) => bucket.shareBps);
  const parts =
    income !== null && shares.length > 0 ? allocate(income, shares) : [];

  return (
    <>
      <Card className="flex flex-col gap-3 max-md:p-4 md:flex-row md:items-center md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-card-title text-text">Thu nhập mỗi tháng</h2>
          <p className="text-small text-text-muted">
            {suggestion
              ? `Lấy từ lương ghi nhận ngày ${dayLabel(localDay(suggestion.occurredAt, timezone))}. Sửa nếu thu nhập thay đổi.`
              : 'Chưa có giao dịch lương nào. Nhập thu nhập bạn dùng để lập kế hoạch.'}
          </p>
        </div>
        <MoneyInput
          className="border border-border md:w-85"
          label="Số tiền"
          kind="income"
          value={income}
          onValueChange={setIncome}
        />
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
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
                'flex min-w-0 cursor-pointer flex-col gap-3 rounded-card p-4.5 text-left shadow-card outline-hidden focus-visible:shadow-halo-button',
                selected
                  ? 'border-2 border-primary bg-primary-soft'
                  : 'border border-border bg-surface hover:bg-surface-2',
              )}
            >
              {/* The badge drops under the name where four cards leave no room. */}
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-4.5 flex-none rounded-full bg-surface',
                    selected
                      ? 'border-[5px] border-primary'
                      : 'border-[1.5px] border-border-strong',
                  )}
                />
                <span className="text-card-title whitespace-nowrap text-text">
                  {copy.name}
                </span>
                {item === 'jars' ? (
                  <span className="ml-auto inline-flex h-5.5 items-center rounded-badge bg-primary-soft px-2 text-caption font-semibold whitespace-nowrap text-primary">
                    Khuyên dùng
                  </span>
                ) : null}
              </span>
              <span className="text-small leading-5 text-text-2">
                {copy.description}
              </span>
              <span aria-hidden="true" className="flex h-2 gap-0.75">
                {copy.segments.map((segment, index) => (
                  <span
                    key={index}
                    className={cn(
                      'rounded-[3px]',
                      SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    )}
                    style={{ flex: `${segment} 1 0` }}
                  />
                ))}
              </span>
              <span className="mt-auto text-caption font-medium text-text-muted">
                Hợp với: {copy.forWhom}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="flex flex-col gap-4 max-md:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-card-title text-text">
              {income !== null && parts.length > 0
                ? `Xem trước · ${METHOD_COPY[method].name} với ${formatVnd(income)} ₫`
                : `Xem trước · ${METHOD_COPY[method].name}`}
            </h2>
            <p className="text-small text-text-muted">
              Sửa tỉ lệ và hạn mức sau khi bắt đầu.
            </p>
          </div>
          <div className="md:w-50">
            <Input
              label={<span className="sr-only">Ngày bắt đầu kỳ</span>}
              suffix="ngày bắt đầu kỳ"
              type="number"
              min={1}
              max={28}
              value={startDay}
              onChange={(event) => setStartDay(event.target.value)}
              className="pr-32 tabular-nums"
            />
          </div>
        </div>

        {parts.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {defaults.map((bucket, index) => (
              <li
                key={bucket.name}
                className="flex min-w-0 flex-col gap-1.5 rounded-icon border border-border p-3"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-8 rounded-full',
                    SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                  )}
                />
                <span className="truncate text-body font-semibold text-text">
                  {bucket.name}
                </span>
                <AmountText amount={parts[index]!} size={15} />
                <span className="text-caption font-medium text-text-muted">
                  {shareLabel(bucket.shareBps)} · mỗi tháng
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-0.5 rounded-icon bg-surface-2 px-4 py-3">
            <span className="text-body font-semibold text-text">
              {method === 'envelopes'
                ? 'Mỗi phong bì nhận một hạn mức riêng'
                : 'Chia từng đồng tới khi còn 0 ₫ chưa phân bổ'}
            </span>
            <span className="text-small text-text-muted">
              {income !== null
                ? `${formatVnd(income)} ₫ chưa được phân bổ. Thêm phong bì và hạn mức ở màn ngân sách sau khi bắt đầu.`
                : 'Nhập thu nhập để xem số tiền cần phân bổ.'}
            </span>
          </div>
        )}
      </Card>

      {!setup.dayIsValid ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          Ngày bắt đầu kỳ phải từ 1 đến 28 để tháng nào cũng có ngày đó.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          {error}
        </p>
      ) : null}
    </>
  );
}
