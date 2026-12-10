/**
 * "Thiết lập kỳ" of S04: the period's settings, each behind a row that opens it
 * as a dialog or a bottom sheet (ADR-051). A failed write stays in it.
 */
import { formatVnd, type BudgetView } from '@fintrack/shared';
import {
  Button,
  Card,
  Checkbox,
  DatePicker,
  DialogActions,
  Input,
  MoneyInput,
  Select,
  Skeleton,
  cn,
} from '@fintrack/ui';
import {
  Banknote,
  CalendarDays,
  ChevronRight,
  Lock,
  Percent,
  Plus,
  Tags,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  changeBudgetStartDay,
  closeBudgetPeriod,
  createBudgetBucket,
  setBudgetMapping,
  updateBudgetPlan,
  updateBudgetShares,
} from '../lib/api.js';
import { getTodayIsoDate } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useActiveWorkspace, useCategoriesQuery } from '../lib/workspace.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from '../shell/form-overlay.js';
import { BUDGET_COPY, parseShareBps, shareLabel } from './copy.js';
import type { BudgetWrite } from './queries.js';

export type SettingsPanel =
  'income' | 'start-day' | 'mapping' | 'add' | 'shares' | 'close';

const PANELS: Record<
  SettingsPanel,
  { title: string; Icon: LucideIcon; text: string }
> = {
  income: {
    title: 'Thu nhập của kỳ',
    Icon: Banknote,
    text: 'Số tiền mà kế hoạch chia ra. Với 6 lọ và 50/30/20, hạn mức các lọ đổi theo; với Zero-based, số chưa phân bổ đổi theo. Giao dịch thu mới không tự đổi số này. Kỳ đã kết thúc phải được chốt trước khi sửa.',
  },
  'start-day': {
    title: 'Ngày bắt đầu kỳ',
    Icon: CalendarDays,
    text: 'Ngày mới áp dụng ngay cho kỳ đang mở. Kỳ đã chốt giữ nguyên, nên khi ngày mới chạm vào kỳ đã chốt, kỳ đang mở vẫn bắt đầu như cũ. Kỳ bị cắt ngắn phải được chốt trước khi sửa kế hoạch.',
  },
  mapping: {
    title: 'Ánh xạ danh mục',
    Icon: Tags,
    text: 'Mỗi phương pháp giữ ánh xạ riêng. Đổi ánh xạ chỉ gom lại chi tiêu của kỳ mở. Một phong bì trong lọ cũng nhận được danh mục.',
  },
  add: {
    title: 'Thêm hạn mức',
    Icon: Plus,
    text: 'Một phong bì mới, đứng riêng hay nằm trong một lọ.',
  },
  shares: {
    title: 'Tỉ lệ 6 lọ',
    Icon: Percent,
    text: 'Các lọ phải cộng lại đúng 100%. Sửa xong thì lưu cùng lúc.',
  },
  close: {
    title: 'Chốt kỳ đã kết thúc',
    Icon: Lock,
    text: 'Chốt kỳ sẽ giữ nguyên kế hoạch và số đã chi của kỳ đó. Giao dịch ghi lùi ngày sau đó không làm kỳ đã chốt thay đổi. Kỳ đã kết thúc phải được chốt trước khi đổi phương pháp, hạn mức hay ánh xạ.',
  },
};

/**
 * A bottom sheet has no line under its title, so what a setting does opens its
 * body there. Which layer it is was settled as it opened, as the overlay does.
 */
export function SheetNote({ text }: { text: string }) {
  const [sheet] = useState(useMediaQuery(PHONE_QUERY));
  return sheet ? (
    <p className="pb-3 text-small leading-[19px] text-text-muted">{text}</p>
  ) : null;
}

interface FormProps {
  workspaceId: string;
  view: BudgetView;
  write: BudgetWrite;
  /** Closes the setting, as its own cancel does. */
  onClose: () => void;
}

/** The fields of a setting, its failure, and its two actions. */
function SettingForm({
  write,
  submit,
  disabled = false,
  onSubmit,
  onClose,
  children,
}: {
  write: BudgetWrite;
  submit: string;
  disabled?: boolean;
  /** Answers whether the write went through. */
  onSubmit: () => Promise<boolean>;
  onClose: () => void;
  children: ReactNode;
}) {
  async function send(event: FormEvent) {
    event.preventDefault();
    if (disabled || write.pending) return;
    if (await onSubmit()) onClose();
  }

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      <fieldset disabled={write.pending} className="contents">
        {children}
        {write.error ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {write.error}
          </p>
        ) : null}
      </fieldset>
      <DialogActions divided className={FORM_ACTIONS}>
        <Button variant="secondary" disabled={write.pending} onClick={onClose}>
          {BUDGET_COPY.cancel}
        </Button>
        <Button type="submit" loading={write.pending} disabled={disabled}>
          {submit}
        </Button>
      </DialogActions>
    </form>
  );
}

function IncomeForm({ workspaceId, view, write, onClose }: FormProps) {
  const current = view.plan!.income;
  const [income, setIncome] = useState<bigint | null>(current);
  return (
    <SettingForm
      write={write}
      submit="Lưu thu nhập"
      disabled={income === null || income <= 0n || income === current}
      onClose={onClose}
      onSubmit={async () =>
        income !== null &&
        (await write.run(() => updateBudgetPlan(workspaceId, { income }))) !==
          null
      }
    >
      <MoneyInput
        className="border border-border"
        label="Số tiền"
        kind="income"
        value={income}
        onValueChange={setIncome}
      />
    </SettingForm>
  );
}

function StartDayForm({ workspaceId, view, write, onClose }: FormProps) {
  const current = view.plan!.startDay;
  const [startDay, setStartDay] = useState(String(current));
  const day = Number(startDay);
  return (
    <SettingForm
      write={write}
      submit="Lưu ngày"
      disabled={
        !Number.isInteger(day) || day < 1 || day > 28 || day === current
      }
      onClose={onClose}
      onSubmit={async () =>
        (await write.run(() =>
          changeBudgetStartDay(workspaceId, { startDay: day }),
        )) !== null
      }
    >
      <Input
        label="Ngày"
        type="number"
        min={1}
        max={28}
        value={startDay}
        onChange={(event) => setStartDay(event.target.value)}
        className="tabular-nums"
      />
    </SettingForm>
  );
}

/** Written as each category changes, so it has no save of its own. */
function MappingForm({ workspaceId, view, write }: FormProps) {
  const categories = useCategoriesQuery(workspaceId);
  const options = [
    { value: 'none', label: BUDGET_COPY.unmappedTitle },
    ...view.buckets
      .filter((bucket) => bucket.parentId === null)
      .map((bucket) => ({ value: bucket.id, label: bucket.name })),
    ...view.buckets
      .filter((bucket) => bucket.parentId !== null)
      .map((bucket) => ({ value: bucket.id, label: `— ${bucket.name}` })),
  ];

  if (!categories.data) {
    return categories.isError ? (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <p role="alert" className="text-small text-text-2">
          {BUDGET_COPY.categoriesError}
        </p>
        <Button
          variant="secondary"
          className="max-md:h-11"
          onClick={() => void categories.refetch()}
        >
          {BUDGET_COPY.retry}
        </Button>
      </div>
    ) : (
      <div
        role="status"
        aria-label={BUDGET_COPY.categoriesLoading}
        className="flex flex-col gap-3"
      >
        <Skeleton className="h-10 w-full rounded-control" />
        <Skeleton className="h-10 w-full rounded-control" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {write.error ? (
        <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
          {write.error}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {categories.data
          .filter((category) => category.kind === 'expense')
          .map((category) => (
            <Select
              key={category.id}
              label={category.name}
              options={options}
              value={
                view.mapping.find((line) => line.categoryId === category.id)
                  ?.bucketId ?? 'none'
              }
              disabled={write.pending}
              onValueChange={(bucketId) => {
                void write.run(() =>
                  setBudgetMapping(
                    workspaceId,
                    category.id,
                    bucketId === 'none' ? null : bucketId,
                  ),
                );
              }}
            />
          ))}
      </div>
    </div>
  );
}

function AddForm({ workspaceId, view, write, onClose }: FormProps) {
  const [name, setName] = useState('');
  const [limit, setLimit] = useState<bigint | null>(null);
  const [parent, setParent] = useState('');
  const [isOther, setIsOther] = useState(false);
  const groups = view.buckets.filter(
    (bucket) => bucket.parentId === null && bucket.shareBps !== null,
  );
  const ratio = groups.length > 0;
  // A parent that the plan no longer has, or none under a ratio method, is
  // shown as "choose one" rather than submitted as a choice the server refuses.
  const chosen = groups.some((group) => group.id === parent) ? parent : '';
  const incomplete =
    name.trim() === '' || limit === null || (ratio && chosen === '');

  return (
    <SettingForm
      write={write}
      submit="Thêm"
      disabled={incomplete}
      onClose={onClose}
      onSubmit={async () =>
        (await write.run(() =>
          createBudgetBucket(workspaceId, {
            name: name.trim(),
            limit: limit!,
            ...(chosen === '' ? {} : { parentId: chosen }),
            ...(chosen !== '' && isOther ? { role: 'other' as const } : {}),
          }),
        )) !== null
      }
    >
      <Input
        label="Tên"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <MoneyInput
        className="border border-border"
        label="Hạn mức"
        kind="transfer"
        value={limit}
        onValueChange={setLimit}
      />
      <Select
        label="Thuộc lọ"
        placeholder="Chọn một lọ"
        options={[
          ...(ratio ? [] : [{ value: 'none', label: 'Ngoài cùng' }]),
          ...groups.map((group) => ({ value: group.id, label: group.name })),
        ]}
        value={chosen || (ratio ? null : 'none')}
        onValueChange={setParent}
      />
      {ratio ? (
        <p className="-mt-2 text-small text-text-muted">
          Phương pháp này đã chia hết thu nhập cho các lọ, nên hạn mức mới nằm
          trong một lọ.
        </p>
      ) : null}
      {chosen !== '' ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-text">
          <Checkbox
            checked={isOther}
            onChange={(event) => setIsOther(event.target.checked)}
          />
          Đây là “Khác” của lọ này, nơi bù hạn mức cho phong bì vượt kế hoạch
        </label>
      ) : null}
    </SettingForm>
  );
}

/** The shares of the six jars, edited together because they are the income. */
function SharesForm({ workspaceId, view, write, onClose }: FormProps) {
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
    <SettingForm
      write={write}
      submit="Lưu tỉ lệ"
      disabled={!valid}
      onClose={onClose}
      onSubmit={async () =>
        (await write.run(() =>
          updateBudgetShares(
            workspaceId,
            shares as { bucketId: string; shareBps: number }[],
          ),
        )) !== null
      }
    >
      <div className="grid grid-cols-2 items-start gap-3">
        {groups.map((group) => (
          <Input
            key={group.id}
            label={group.name}
            suffix="%"
            inputMode="decimal"
            value={text[group.id] ?? ''}
            onChange={(event) =>
              setText({ ...text, [group.id]: event.target.value })
            }
            className="tabular-nums"
          />
        ))}
      </div>
      <p
        className={cn(
          'text-small font-semibold',
          valid ? 'text-text-muted' : 'text-danger',
        )}
      >
        Tổng: {shareLabel(total)} / 100%
      </p>
    </SettingForm>
  );
}

function CloseForm({ workspaceId, write, onClose }: FormProps) {
  const timezone = useActiveWorkspace().timezone;
  const today = getTodayIsoDate(timezone);
  const [day, setDay] = useState(today);
  return (
    <SettingForm
      write={write}
      submit="Chốt kỳ"
      disabled={day === ''}
      onClose={onClose}
      onSubmit={async () =>
        (await write.run(() => closeBudgetPeriod(workspaceId, day), {
          refreshCurrent: true,
          notice: BUDGET_COPY.closedNotice,
        })) !== null
      }
    >
      <DatePicker
        label="Ngày trong kỳ"
        today={today}
        value={day}
        onValueChange={setDay}
      />
    </SettingForm>
  );
}

const FORMS = {
  income: IncomeForm,
  'start-day': StartDayForm,
  mapping: MappingForm,
  add: AddForm,
  shares: SharesForm,
  close: CloseForm,
};

export function PlanSettings({
  workspaceId,
  view,
  write,
  panel,
  onPanel,
}: {
  workspaceId: string;
  view: BudgetView;
  write: BudgetWrite;
  panel: SettingsPanel | null;
  onPanel: (panel: SettingsPanel | null) => void;
}) {
  // The last one stays named while its layer closes.
  const [last, setLast] = useState<SettingsPanel>('start-day');
  const shown = panel ?? last;
  const rows: SettingsPanel[] = [
    'income',
    'start-day',
    'mapping',
    'add',
    ...(view.plan!.method === 'jars' ? (['shares'] as const) : []),
    'close',
  ];
  const Form = FORMS[shown];

  function open(next: SettingsPanel) {
    write.clearError();
    setLast(next);
    onPanel(next);
  }

  function close() {
    write.clearError();
    onPanel(null);
  }

  return (
    <section aria-label={BUDGET_COPY.settingsTitle} className="flex flex-col">
      <Card className="flex flex-col max-md:p-4">
        <h2 className="pb-1 text-card-title text-text">
          {BUDGET_COPY.settingsTitle}
        </h2>
        <ul className="flex flex-col">
          {rows.map((row) => {
            const { title, Icon } = PANELS[row];
            return (
              <li key={row} className="border-t border-border first:border-t-0">
                <button
                  type="button"
                  onClick={() => open(row)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-icon-sm text-left outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button"
                >
                  <span className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface-2 text-text-2">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-body text-text">
                    {row === 'start-day'
                      ? `${title} · ngày ${view.plan!.startDay}`
                      : row === 'income'
                        ? `${title} · ${formatVnd(view.plan!.income)} ₫`
                        : title}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 flex-none text-text-muted"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      <FormOverlay
        open={panel !== null}
        onOpenChange={(next) => {
          if (!next && !write.pending) close();
        }}
        title={PANELS[shown].title}
        hint={PANELS[shown].text}
        description={PANELS[shown].text}
      >
        {panel ? (
          <>
            <SheetNote text={PANELS[panel].text} />
            <Form
              // The shares are read again when the plan changed under them.
              key={panel === 'shares' ? `shares-${view.plan!.revision}` : panel}
              workspaceId={workspaceId}
              view={view}
              write={write}
              onClose={close}
            />
          </>
        ) : null}
      </FormOverlay>
    </section>
  );
}
