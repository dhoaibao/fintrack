import {
  MAX_VND_AMOUNT,
  formatVnd,
  type BudgetBucketView,
  type BudgetView,
} from '@fintrack/shared';
import { Button, Card, MoneyInput, cn } from '@fintrack/ui';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import {
  changeBudgetStartDay,
  closeBudgetPeriod,
  coverBudgetBucket,
  createBudgetBucket,
  setBudgetMapping,
  updateBudgetBucket,
  updateBudgetPlan,
  updateBudgetShares,
} from '../lib/api.js';
import { useActiveWorkspace, useCategoriesQuery } from '../lib/workspace.js';
import { getTodayIsoDate } from '../lib/date.js';
import {
  METHOD_COPY,
  METHOD_ORDER,
  SEGMENT_COLORS,
  STATUS_COPY,
  dayLabel,
  pacePercent,
  paceText,
  parseShareBps,
  percentOf,
  remainingText,
  shareLabel,
  shortVnd,
} from './copy.js';
import { AutomationBlock } from './automation-block.js';
import { useBudgetWrite } from './queries.js';

const TONE = {
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  danger: 'bg-danger-bg text-danger-fg',
} as const;

const BAR = {
  success: 'bg-brand-600',
  warning: 'bg-warning-fg',
  danger: 'bg-danger-fg',
} as const;

function StatusPill({ status }: { status: BudgetBucketView['status'] }) {
  if (status === null) {
    return (
      <span className="inline-flex h-6.5 items-center rounded-full bg-ink-100 px-3 text-caption font-bold whitespace-nowrap text-ink-600">
        Lọ để dành
      </span>
    );
  }
  const copy = STATUS_COPY[status];
  return (
    <span
      className={cn(
        'inline-flex h-6.5 items-center rounded-full px-3 text-caption font-bold whitespace-nowrap',
        TONE[copy.tone],
      )}
    >
      {copy.label}
    </span>
  );
}

function BucketBar({
  view,
  bucket,
}: {
  view: BudgetView;
  bucket: BudgetBucketView;
}) {
  const spent = percentOf(bucket.spent, bucket.limit);
  const tone =
    bucket.status === null ? 'success' : STATUS_COPY[bucket.status].tone;
  return (
    <div className="relative h-2.5 rounded-full bg-ink-100">
      <div
        className={cn('h-full rounded-full', BAR[tone])}
        style={{ width: `${spent}%` }}
      />
      {bucket.status === null ? null : (
        <span
          aria-hidden="true"
          data-testid="pace-tick"
          className="absolute -top-1 -bottom-1 w-[3px] rounded-[2px] bg-ink-900"
          style={{ left: `${pacePercent(view.pace)}%` }}
        />
      )}
    </div>
  );
}

/** An envelope under a jar: its own limit, its own pace, and its cover offer. */
function ChildRow({
  view,
  child,
  onCover,
  onLimit,
}: {
  view: BudgetView;
  child: BudgetBucketView;
  onCover: (bucket: BudgetBucketView, source: BudgetBucketView) => void;
  onLimit: (
    bucket: BudgetBucketView,
    limit: bigint,
    expectedLimit: bigint,
  ) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [base, setBase] = useState(child.limit);
  const [limit, setLimit] = useState<bigint | null>(child.limit);
  const source = coverSourceOf(view, child);
  const canCover = coverIsOffered(child, source);

  return (
    <div className="flex flex-col gap-1.5 py-2 text-small">
      <div className="flex items-center justify-between gap-2">
        <span className="text-ink-600">{child.name}</span>
        <span className="font-semibold tabular-nums">
          {shortVnd(child.spent)} / {shortVnd(child.limit)}
        </span>
      </div>
      <BucketBar view={view} bucket={child} />
      {child.status === null ? null : (
        <span
          className={cn(
            'font-semibold',
            child.status === 'on_pace'
              ? 'text-success-fg'
              : child.status === 'ahead_of_pace'
                ? 'text-warning-fg'
                : 'text-danger-fg',
          )}
        >
          {paceText(child.status, child.spent, child.limit, child.expected)}
        </span>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {canCover ? (
          <button
            type="button"
            className="min-h-11 w-fit cursor-pointer rounded-full text-small font-bold text-brand-700 outline-hidden focus-visible:shadow-button-ring hover:underline"
            onClick={() => onCover(child, source)}
          >
            Bù từ {source.name}
          </button>
        ) : null}
        <button
          type="button"
          className="min-h-11 w-fit cursor-pointer rounded-full text-small font-bold text-brand-700 outline-hidden focus-visible:shadow-button-ring hover:underline"
          onClick={() => {
            if (!editing) {
              setLimit(child.limit);
              setBase(child.limit);
            }
            setEditing(!editing);
          }}
        >
          {editing ? 'Thôi sửa' : 'Sửa hạn mức'}
        </button>
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <MoneyInput
            label="Hạn mức của phong bì"
            value={limit}
            onValueChange={(value) => setLimit(value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                if (limit === null) return;
                void onLimit(child, limit, base).then(() => setEditing(false));
              }}
            >
              Lưu hạn mức
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setLimit(child.limit);
                setEditing(false);
              }}
            >
              Huỷ
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The "Khác" of the same parent that an over-plan bucket is covered from. */
/** Whether a cover is both funded by its source and storable on the target. */
function coverIsOffered(
  bucket: BudgetBucketView,
  source: BudgetBucketView | undefined,
): source is BudgetBucketView {
  if (source === undefined) return false;
  if (bucket.status !== 'over_plan') return false;
  const over = bucket.spent - bucket.limit;
  if (source.limit - source.spent < over) return false;
  // The server refuses a limit it could not store, so no offer is made.
  return bucket.limit + over <= MAX_VND_AMOUNT;
}

function coverSourceOf(
  view: BudgetView,
  bucket: BudgetBucketView,
): BudgetBucketView | undefined {
  return view.buckets.find(
    (item) =>
      item.role === 'other' &&
      item.id !== bucket.id &&
      item.parentId === bucket.parentId,
  );
}

function BucketCard({
  view,
  bucket,
  onCover,
  onLimit,
}: {
  view: BudgetView;
  bucket: BudgetBucketView;
  onCover: (bucket: BudgetBucketView, source: BudgetBucketView) => void;
  onLimit: (
    bucket: BudgetBucketView,
    limit: bigint,
    expectedLimit: bigint,
  ) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [base, setBase] = useState(bucket.limit);
  const [limit, setLimit] = useState<bigint | null>(bucket.limit);
  const saving = bucket.status === null;
  const children = view.buckets.filter((item) => item.parentId === bucket.id);

  return (
    <Card
      className="flex flex-col gap-3.5 p-5"
      data-bucket-key={bucket.key ?? undefined}
    >
      <div className="flex items-center gap-3">
        <div className="flex flex-1 flex-col">
          <span className="text-legacy-body font-semibold">{bucket.name}</span>
          <span className="text-small text-ink-600">
            {bucket.shareBps === null
              ? 'Hạn mức tự đặt'
              : `${shareLabel(bucket.shareBps)} thu nhập`}
          </span>
        </div>
        <StatusPill status={bucket.status} />
      </div>

      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className="text-h3 font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">
          {formatVnd(bucket.spent)} ₫
        </span>
        <span className="text-body-sm font-semibold text-ink-600 tabular-nums">
          / {formatVnd(bucket.limit)} ₫
        </span>
      </div>

      {saving ? null : <BucketBar view={view} bucket={bucket} />}

      <span
        className={cn(
          'text-small font-semibold',
          bucket.status === null
            ? 'text-ink-600'
            : bucket.status === 'on_pace'
              ? 'text-success-fg'
              : bucket.status === 'ahead_of_pace'
                ? 'text-warning-fg'
                : 'text-danger-fg',
        )}
      >
        {saving
          ? `Lọ để dành · ${
              bucket.limit > 0n && bucket.spent >= bucket.limit
                ? 'đã đủ'
                : 'chưa đủ'
            }`
          : bucket.status !== null
            ? paceText(
                bucket.status,
                bucket.spent,
                bucket.limit,
                bucket.expected,
              )
            : null}
      </span>

      {children.length > 0 ? (
        <div className="flex flex-col divide-y divide-ink-100 border-t-2 border-ink-100 pt-2">
          {children.map((child) => (
            <ChildRow
              key={child.id}
              view={view}
              child={child}
              onCover={onCover}
              onLimit={onLimit}
            />
          ))}
        </div>
      ) : null}

      {bucket.shareBps === null ? (
        <div className="flex flex-col gap-2 border-t-2 border-ink-100 pt-3">
          <span className="text-small font-semibold text-brand-700">
            {saving
              ? null
              : remainingText(bucket.limit, bucket.spent, view.pace)}
          </span>
          {editing ? (
            <div className="flex flex-col gap-2">
              <MoneyInput
                label="Hạn mức mới"
                value={limit}
                onValueChange={(value) => setLimit(value)}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    if (limit === null) return;
                    void onLimit(bucket, limit, base).then(() =>
                      setEditing(false),
                    );
                  }}
                >
                  Lưu hạn mức
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setLimit(bucket.limit);
                    setEditing(false);
                  }}
                >
                  Huỷ
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="h-11 w-fit cursor-pointer rounded-full text-small font-bold text-brand-700 outline-hidden focus-visible:shadow-button-ring hover:underline"
              onClick={() => {
                setLimit(bucket.limit);
                setBase(bucket.limit);
                setEditing(true);
              }}
            >
              Sửa hạn mức
            </button>
          )}
        </div>
      ) : null}
    </Card>
  );
}

/** A row of the mobile jar list, which opens its own detail below it. */
function MobileJarRow({
  view,
  bucket,
  onCover,
  onLimit,
}: {
  view: BudgetView;
  bucket: BudgetBucketView;
  onCover: (bucket: BudgetBucketView, source: BudgetBucketView) => void;
  onLimit: (
    bucket: BudgetBucketView,
    limit: bigint,
    expectedLimit: bigint,
  ) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        data-bucket-key={bucket.key ?? undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl bg-card p-4 text-left outline-hidden focus-visible:shadow-button-ring"
      >
        <span className="flex flex-1 flex-col gap-1.5">
          <span className="text-legacy-body font-semibold">{bucket.name}</span>
          <span className="text-small text-ink-600 tabular-nums">
            {shortVnd(bucket.spent)} / {shortVnd(bucket.limit)}
          </span>
          <BucketBar view={view} bucket={bucket} />
        </span>
        <StatusPill status={bucket.status} />
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 text-ink-500', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <BucketCard
          view={view}
          bucket={bucket}
          onCover={onCover}
          onLimit={onLimit}
        />
      ) : null}
    </div>
  );
}

/** The shares of the six jars, edited together because they are the income. */
function SharesEditor({
  view,
  onSave,
}: {
  view: BudgetView;
  onSave: (shares: { bucketId: string; shareBps: number }[]) => void;
}) {
  const groups = view.buckets.filter((bucket) => bucket.role === 'group');
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      groups.map((group) => [
        group.id,
        shareLabel(group.shareBps ?? 0).replace('%', ''),
      ]),
    ),
  );
  const shares = groups.map((group) => ({
    bucketId: group.id,
    shareBps: parseShareBps(text[group.id] ?? ''),
  }));
  const total = shares.reduce((sum, share) => sum + (share.shareBps ?? 0), 0);
  const valid =
    shares.every((share) => share.shareBps !== null) && total === 10_000;

  return (
    <Card className="flex flex-col gap-3 p-5">
      <span className="text-legacy-body font-semibold">
        Tỉ lệ của 6 chiếc lọ
      </span>
      <span className="text-body-sm text-ink-600">
        Các lọ phải cộng lại đúng 100%. Sửa xong thì lưu cùng lúc.
      </span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {groups.map((group) => (
          <label
            key={group.id}
            className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
          >
            {group.name}
            <span className="flex items-center gap-1">
              <input
                inputMode="decimal"
                value={text[group.id] ?? ''}
                onChange={(event) =>
                  setText({ ...text, [group.id]: event.target.value })
                }
                className="h-11 w-24 rounded-md border-2 border-input bg-card px-3 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
              />
              <span className="text-ink-600">%</span>
            </span>
          </label>
        ))}
      </div>
      <span
        className={cn(
          'text-small font-semibold',
          valid ? 'text-ink-600' : 'text-danger-fg',
        )}
      >
        Tổng: {shareLabel(total)} / 100%
      </span>
      <div>
        <Button
          disabled={!valid}
          onClick={() =>
            onSave(shares as { bucketId: string; shareBps: number }[])
          }
        >
          Lưu tỉ lệ
        </Button>
      </div>
    </Card>
  );
}

/**
 * S04: the plan of the open period. Every state is also said in words, a jar to
 * set aside has no pace, and only the actions of this slice are offered.
 */
export function PlanScreen({
  workspaceId,
  view,
}: {
  workspaceId: string;
  view: BudgetView;
}) {
  const plan = view.plan!;
  const timezone = useActiveWorkspace().timezone;
  const { run, pending, error, notice } = useBudgetWrite(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);
  const [panel, setPanel] = useState<
    'start-day' | 'close' | 'mapping' | 'add' | 'shares' | null
  >(null);
  const [startDay, setStartDay] = useState(String(plan.startDay));
  const [closeStart, setCloseStart] = useState(
    () => getTodayIsoDate(timezone) ?? '',
  );
  const [newName, setNewName] = useState('');
  const [newLimit, setNewLimit] = useState<bigint | null>(null);
  const [newParent, setNewParent] = useState('');
  const [newIsOther, setNewIsOther] = useState(false);
  const [covering, setCovering] = useState<{
    bucket: BudgetBucketView;
    source: BudgetBucketView;
    amount: bigint;
    periodStart: string;
    revision: number;
  } | null>(null);

  const topLevel = view.buckets.filter((bucket) => bucket.parentId === null);
  const groups = topLevel.filter((bucket) => bucket.shareBps !== null);
  const children = view.buckets.filter((bucket) => bucket.parentId !== null);
  const spent = view.spentTotal;
  const left = plan.income > spent ? plan.income - spent : 0n;
  const closed = view.closedAt !== null;
  const ratioMethod = groups.length > 0;
  // A parent that the plan no longer has, or none under a ratio method, is
  // shown as "choose one" rather than submitted as a choice the server refuses.
  const chosenParent =
    newParent !== '' && groups.some((group) => group.id === newParent)
      ? newParent
      : '';

  const onCover = (bucket: BudgetBucketView, source: BudgetBucketView) =>
    setCovering({
      bucket,
      source,
      amount: bucket.spent - bucket.limit,
      periodStart: view.period.start,
      revision: plan.revision,
    });
  const onLimit = async (
    bucket: BudgetBucketView,
    limit: bigint,
    expectedLimit: bigint,
  ) => {
    const next = await run(() =>
      updateBudgetBucket(workspaceId, bucket.id, { limit, expectedLimit }),
    );
    return next !== null;
  };

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-col gap-3 px-1 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-legacy-h1 font-bold tracking-[-0.03em]">
            Ngân sách
          </h1>
          <p className="text-body-sm text-ink-600">
            {METHOD_COPY[plan.method].name} · {dayLabel(view.period.start)} –{' '}
            {dayLabel(view.period.end)}
            {closed ? ' · kỳ đã chốt' : ''}
          </p>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-full bg-card p-1 lg:flex-wrap">
          {METHOD_ORDER.map((method) => (
            <button
              key={method}
              type="button"
              disabled={pending || closed}
              aria-pressed={method === plan.method}
              onClick={() => {
                if (method === plan.method) return;
                void run(() => updateBudgetPlan(workspaceId, { method }));
              }}
              className={cn(
                'inline-flex h-11 cursor-pointer items-center rounded-full px-4 text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 lg:h-10',
                method === plan.method
                  ? 'bg-ink-900 text-card'
                  : 'text-ink-600 hover:text-ink-900',
              )}
            >
              {METHOD_COPY[method].name}
            </button>
          ))}
        </div>
      </div>

      {/* The remaining amount leads on a phone; on a desktop the card does. */}
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="text-body-sm font-semibold text-ink-500">
              Còn lại kỳ này
            </span>
            <span className="text-[36px] leading-11 font-bold tracking-[-0.04em] text-ink-900 tabular-nums lg:text-legacy-h1">
              {formatVnd(left)} ₫
            </span>
            <span className="text-small font-semibold text-brand-700">
              {remainingText(plan.income, spent, view.pace)}
            </span>
          </div>
          <div className="flex gap-6 lg:gap-10">
            <div className="flex flex-col gap-0.5">
              <span className="text-body-sm font-semibold text-ink-500">
                Thu nhập
              </span>
              <span className="text-h3 font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">
                {formatVnd(plan.income)} ₫
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-body-sm font-semibold text-ink-500">
                Đã chi
              </span>
              <span className="text-h3 font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">
                {formatVnd(spent)} ₫
              </span>
            </div>
            {plan.method === 'zero_based' ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-body-sm font-semibold text-ink-500">
                  Chưa phân bổ
                </span>
                <span className="text-h3 font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">
                  {formatVnd(view.unassigned)} ₫
                </span>
              </div>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <span
              className={cn(
                'inline-flex h-8 w-fit items-center rounded-full px-3.5 text-small font-bold',
                plan.status === 'active'
                  ? 'bg-success-bg text-success-fg'
                  : 'bg-warning-bg text-warning-fg',
              )}
            >
              {plan.status === 'active'
                ? 'Kế hoạch đang chạy'
                : 'Bản nháp · còn tiền chưa phân bổ'}
            </span>
            <span className="text-small text-ink-600">
              Nhịp {pacePercent(view.pace)}% · ngày {view.pace.elapsedDays}/
              {view.pace.totalDays}
            </span>
          </div>
        </div>
        {groups.length > 0 ? (
          <div className="flex gap-1">
            {groups.map((group, index) => (
              <div
                key={group.id}
                className="flex min-w-0 flex-col gap-2"
                style={{ flex: `${group.shareBps ?? 0} 1 0` }}
              >
                <div
                  className={cn(
                    'h-7 rounded-md',
                    SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                  )}
                />
                <span className="truncate text-small font-semibold">
                  {group.name}{' '}
                  <span className="text-ink-500">
                    {shareLabel(group.shareBps ?? 0)}
                  </span>
                </span>
                <span className="truncate text-small text-ink-600">
                  {shortVnd(group.limit)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="flex items-center gap-2.5 rounded-2xl bg-ink-50 px-4 py-3 text-body-sm text-ink-700">
        <span className="h-4 w-[3px] flex-none rounded-[2px] bg-ink-900" />
        <span>
          <strong className="font-semibold">Nhịp là gì?</strong> Hôm nay là ngày{' '}
          {view.pace.elapsedDays}/{view.pace.totalDays}, nên nếu chi đều tay thì
          mỗi lọ đã dùng khoảng {pacePercent(view.pace)}%. Vạch đen trên mỗi
          thanh đánh dấu mức đó. Thanh vượt vạch nghĩa là đang tiêu nhanh hơn kế
          hoạch.
        </span>
      </div>

      {error ? (
        <p
          className="px-1 text-small font-semibold text-danger-fg"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          className="px-1 text-small font-semibold text-success-fg"
          role="status"
        >
          {notice}
        </p>
      ) : null}

      {/* A phone lists the jars and opens one; a desktop shows them all. */}
      <div className="flex flex-col gap-3 lg:hidden">
        {topLevel.map((bucket) => (
          <MobileJarRow
            key={bucket.id}
            view={view}
            bucket={bucket}
            onCover={onCover}
            onLimit={onLimit}
          />
        ))}
      </div>
      <div className="hidden gap-3 lg:grid lg:grid-cols-3 lg:gap-4">
        {topLevel.map((bucket) => (
          <BucketCard
            key={bucket.id}
            view={view}
            bucket={bucket}
            onCover={onCover}
            onLimit={onLimit}
          />
        ))}
      </div>

      {covering ? (
        <Card className="flex flex-col gap-2 border-2 border-brand-600 p-5">
          <span className="text-legacy-body font-semibold">
            Bù {formatVnd(covering.amount)} ₫ cho {covering.bucket.name} từ{' '}
            {covering.source.name}?
          </span>
          <span className="text-body-sm text-ink-600">
            Chỉ hai hạn mức đổi, tổng không đổi và không có giao dịch nào được
            ghi.
          </span>
          <div className="flex gap-2">
            <Button
              loading={pending}
              onClick={() => {
                const request = covering;
                void run(() =>
                  coverBudgetBucket(workspaceId, {
                    expectedRevision: request.revision,
                    bucketId: request.bucket.id,
                    sourceBucketId: request.source.id,
                    periodStart: request.periodStart,
                    amount: request.amount,
                    expectedBucketLimit: request.bucket.limit,
                    expectedSourceLimit: request.source.limit,
                  }),
                );
                setCovering(null);
              }}
            >
              Xác nhận bù
            </Button>
            <Button variant="secondary" onClick={() => setCovering(null)}>
              Huỷ
            </Button>
          </div>
        </Card>
      ) : null}

      {view.unmapped.length > 0 ? (
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-legacy-body font-semibold">Chưa phân loại</span>
          <span className="text-body-sm text-ink-600">
            Những danh mục này chưa thuộc lọ nào, nên đứng riêng thay vì bị gộp
            vào Khác. Số đã chi ở trên đã tính cả chúng.
          </span>
          <div className="flex flex-col divide-y divide-ink-100">
            {view.unmapped.map((line) => (
              <div
                key={line.categoryId}
                className="flex items-center justify-between py-2 text-small"
              >
                <span className="text-ink-700">{line.name}</span>
                <span className="font-semibold tabular-nums">
                  {shortVnd(line.spent)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setPanel(panel === 'start-day' ? null : 'start-day')}
        >
          Ngày bắt đầu kỳ
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setPanel(panel === 'mapping' ? null : 'mapping')}
        >
          Ánh xạ danh mục
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setPanel(panel === 'add' ? null : 'add')}
        >
          Thêm hạn mức
        </Button>
        {plan.method === 'jars' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPanel(panel === 'shares' ? null : 'shares')}
          >
            Tỉ lệ 6 lọ
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setPanel(panel === 'close' ? null : 'close')}
        >
          Chốt kỳ đã kết thúc
        </Button>
      </div>

      {panel === 'shares' ? (
        <SharesEditor
          key={`shares-${plan.revision}`}
          view={view}
          onSave={(shares) => {
            void run(() => updateBudgetShares(workspaceId, shares));
          }}
        />
      ) : null}

      {panel === 'start-day' ? (
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-legacy-body font-semibold">
            Ngày bắt đầu kỳ
          </span>
          <span className="text-body-sm text-ink-600">
            Kỳ đang mở giữ nguyên ranh giới. Ngày mới áp dụng từ kỳ sau, có một
            kỳ nối những ngày còn lại để không ngày nào bị thiếu hay tính hai
            lần.
          </span>
          <div className="flex items-end gap-2">
            <label
              htmlFor="budget-start-day-plan"
              className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
            >
              Ngày
              <input
                id="budget-start-day-plan"
                type="number"
                min={1}
                max={28}
                value={startDay}
                onChange={(event) => setStartDay(event.target.value)}
                className="h-11 w-24 rounded-md border-2 border-input bg-card px-3 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
              />
            </label>
            <Button
              loading={pending}
              onClick={() => {
                void run(() =>
                  changeBudgetStartDay(workspaceId, {
                    startDay: Number(startDay),
                  }),
                );
              }}
            >
              Lưu ngày
            </Button>
          </div>
        </Card>
      ) : null}

      {panel === 'mapping' ? (
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-legacy-body font-semibold">
            Ánh xạ danh mục
          </span>
          <span className="text-body-sm text-ink-600">
            Mỗi phương pháp giữ ánh xạ riêng. Đổi ánh xạ chỉ gom lại chi tiêu
            của kỳ mở. Một phong bì trong lọ cũng nhận được danh mục.
          </span>
          <div className="flex flex-col divide-y divide-ink-100">
            {(categoriesQuery.data ?? [])
              .filter((category) => category.kind === 'expense')
              .map((category) => (
                <label
                  key={category.id}
                  className="flex min-h-11 items-center justify-between gap-3 py-2 text-small"
                >
                  <span className="text-ink-700">{category.name}</span>
                  <select
                    className="h-11 rounded-md border-2 border-input bg-card px-2 text-small font-medium"
                    value={
                      view.mapping.find(
                        (line) => line.categoryId === category.id,
                      )?.bucketId ?? ''
                    }
                    onChange={(event) => {
                      const bucketId = event.target.value;
                      void run(() =>
                        setBudgetMapping(
                          workspaceId,
                          category.id,
                          bucketId === '' ? null : bucketId,
                        ),
                      );
                    }}
                  >
                    <option value="">Chưa phân loại</option>
                    {topLevel.map((bucket) => (
                      <option key={bucket.id} value={bucket.id}>
                        {bucket.name}
                      </option>
                    ))}
                    {children.map((bucket) => (
                      <option key={bucket.id} value={bucket.id}>
                        {'— '}
                        {bucket.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
          </div>
        </Card>
      ) : null}

      {panel === 'add' ? (
        <Card className="flex flex-col gap-3 p-5">
          <span className="text-legacy-body font-semibold">Thêm hạn mức</span>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <label
              htmlFor="budget-bucket-name"
              className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
            >
              Tên
              <input
                id="budget-bucket-name"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                className="h-11 rounded-md border-2 border-input bg-card px-3 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
              />
            </label>
            <div>
              <MoneyInput
                label="Hạn mức"
                value={newLimit}
                onValueChange={(value) => setNewLimit(value)}
              />
            </div>
            <label
              htmlFor="budget-bucket-parent"
              className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
            >
              Thuộc lọ
              <select
                id="budget-bucket-parent"
                className="h-11 rounded-md border-2 border-input bg-card px-2 text-legacy-body font-medium"
                value={chosenParent}
                onChange={(event) => setNewParent(event.target.value)}
              >
                {ratioMethod ? null : <option value="">Ngoài cùng</option>}
                {ratioMethod ? (
                  <option value="" disabled>
                    Chọn một lọ
                  </option>
                ) : null}
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {ratioMethod ? (
            <span className="text-small text-ink-600">
              Phương pháp này đã chia hết thu nhập cho các lọ, nên hạn mức mới
              nằm trong một lọ.
            </span>
          ) : null}
          {chosenParent !== '' ? (
            <label
              htmlFor="budget-bucket-other"
              className="flex min-h-11 items-center gap-2 text-body-sm font-semibold text-ink-700"
            >
              <input
                id="budget-bucket-other"
                type="checkbox"
                checked={newIsOther}
                onChange={(event) => setNewIsOther(event.target.checked)}
                className="size-4 accent-brand-600"
              />
              Đây là “Khác” của lọ này, nơi bù hạn mức cho phong bì vượt kế
              hoạch
            </label>
          ) : null}
          <div>
            <Button
              loading={pending}
              disabled={
                newName.trim() === '' ||
                newLimit === null ||
                (ratioMethod && chosenParent === '')
              }
              onClick={() => {
                if (newLimit === null) return;
                void run(() =>
                  createBudgetBucket(workspaceId, {
                    name: newName.trim(),
                    limit: newLimit,
                    ...(chosenParent === '' ? {} : { parentId: chosenParent }),
                    ...(chosenParent !== '' && newIsOther
                      ? { role: 'other' as const }
                      : {}),
                  }),
                );
                setNewName('');
                setNewLimit(null);
                setNewIsOther(false);
              }}
            >
              Thêm
            </Button>
          </div>
        </Card>
      ) : null}

      {panel === 'close' ? (
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-legacy-body font-semibold">
            Chốt kỳ đã kết thúc
          </span>
          <span className="text-body-sm text-ink-600">
            Chốt kỳ sẽ giữ nguyên kế hoạch và số đã chi của kỳ đó. Giao dịch ghi
            lùi ngày sau đó không làm kỳ đã chốt thay đổi. Kỳ đã kết thúc phải
            được chốt trước khi đổi phương pháp, hạn mức hay ánh xạ.
          </span>
          <div className="flex items-end gap-2">
            <label
              htmlFor="budget-close-date"
              className="flex flex-col gap-1 text-body-sm font-semibold text-ink-700"
            >
              Ngày trong kỳ
              <input
                id="budget-close-date"
                type="date"
                value={closeStart}
                onChange={(event) => setCloseStart(event.target.value)}
                className="h-11 rounded-md border-2 border-input bg-card px-3 text-legacy-body font-medium text-ink-900 outline-hidden focus:border-brand-600 focus:shadow-focus-ring"
              />
            </label>
            <Button
              loading={pending}
              disabled={closeStart === ''}
              onClick={() => {
                void run(() => closeBudgetPeriod(workspaceId, closeStart), {
                  refreshCurrent: true,
                  notice: 'Đã chốt kỳ. Kế hoạch đang mở vẫn là kỳ hiện tại.',
                });
              }}
            >
              Chốt kỳ
            </Button>
          </div>
        </Card>
      ) : null}

      {/* The rules run for the open period; a closed one is only read. */}
      {closed ? null : (
        <AutomationBlock
          workspaceId={workspaceId}
          method={plan.method}
          periodStart={view.period.start}
        />
      )}
    </section>
  );
}
