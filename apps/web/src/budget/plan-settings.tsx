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
  useCopy,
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
import { PANEL_COPY, SETTINGS_COPY } from './form-copy.js';
import type { BudgetWrite } from './queries.js';

export type SettingsPanel =
  'income' | 'start-day' | 'mapping' | 'add' | 'shares' | 'close';

const PANEL_ICONS: Record<SettingsPanel, LucideIcon> = {
  income: Banknote,
  'start-day': CalendarDays,
  mapping: Tags,
  add: Plus,
  shares: Percent,
  close: Lock,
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
  const copy = useCopy(BUDGET_COPY);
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
          {copy.cancel}
        </Button>
        <Button type="submit" loading={write.pending} disabled={disabled}>
          {submit}
        </Button>
      </DialogActions>
    </form>
  );
}

function IncomeForm({ workspaceId, view, write, onClose }: FormProps) {
  const words = useCopy(SETTINGS_COPY);
  const current = view.plan!.income;
  const [income, setIncome] = useState<bigint | null>(current);
  return (
    <SettingForm
      write={write}
      submit={words.saveIncome}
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
        label={words.amount}
        kind="income"
        value={income}
        onValueChange={setIncome}
      />
    </SettingForm>
  );
}

function StartDayForm({ workspaceId, view, write, onClose }: FormProps) {
  const words = useCopy(SETTINGS_COPY);
  const current = view.plan!.startDay;
  const [startDay, setStartDay] = useState(String(current));
  const day = Number(startDay);
  return (
    <SettingForm
      write={write}
      submit={words.saveDay}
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
        label={words.day}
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
  const copy = useCopy(BUDGET_COPY);
  const categories = useCategoriesQuery(workspaceId);
  const options = [
    { value: 'none', label: copy.unmappedTitle },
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
          {copy.categoriesError}
        </p>
        <Button
          variant="secondary"
          className="max-md:h-11"
          onClick={() => void categories.refetch()}
        >
          {copy.retry}
        </Button>
      </div>
    ) : (
      <div
        role="status"
        aria-label={copy.categoriesLoading}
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
  const words = useCopy(SETTINGS_COPY);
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
      submit={words.add}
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
        label={words.name}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <MoneyInput
        className="border border-border"
        label={words.limit}
        kind="transfer"
        value={limit}
        onValueChange={setLimit}
      />
      <Select
        label={words.parent}
        placeholder={words.parentEmpty}
        options={[
          ...(ratio ? [] : [{ value: 'none', label: words.topLevel }]),
          ...groups.map((group) => ({ value: group.id, label: group.name })),
        ]}
        value={chosen || (ratio ? null : 'none')}
        onValueChange={setParent}
      />
      {ratio ? (
        <p className="-mt-2 text-small text-text-muted">{words.ratioNote}</p>
      ) : null}
      {chosen !== '' ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-text">
          <Checkbox
            checked={isOther}
            onChange={(event) => setIsOther(event.target.checked)}
          />
          {words.isOther}
        </label>
      ) : null}
    </SettingForm>
  );
}

/** The shares of the six jars, edited together because they are the income. */
function SharesForm({ workspaceId, view, write, onClose }: FormProps) {
  const words = useCopy(SETTINGS_COPY);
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
      submit={words.saveShares}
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
        {words.total(shareLabel(total))}
      </p>
    </SettingForm>
  );
}

function CloseForm({ workspaceId, write, onClose }: FormProps) {
  const copy = useCopy(BUDGET_COPY);
  const words = useCopy(SETTINGS_COPY);
  const timezone = useActiveWorkspace().timezone;
  const today = getTodayIsoDate(timezone);
  const [day, setDay] = useState(today);
  return (
    <SettingForm
      write={write}
      submit={words.closePeriod}
      disabled={day === ''}
      onClose={onClose}
      onSubmit={async () =>
        (await write.run(() => closeBudgetPeriod(workspaceId, day), {
          refreshCurrent: true,
          notice: copy.closedNotice,
        })) !== null
      }
    >
      <DatePicker
        label={words.dayInPeriod}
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
  const copy = useCopy(BUDGET_COPY);
  const words = useCopy(SETTINGS_COPY);
  const panels = useCopy(PANEL_COPY);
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
    <section aria-label={copy.settingsTitle} className="flex flex-col">
      <Card className="flex flex-col max-md:p-4">
        <h2 className="pb-1 text-card-title text-text">{copy.settingsTitle}</h2>
        <ul className="flex flex-col">
          {rows.map((row) => {
            const { title } = panels[row];
            const Icon = PANEL_ICONS[row];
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
                      ? words.startDayRow(title, view.plan!.startDay)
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
        title={panels[shown].title}
        hint={panels[shown].text}
        description={panels[shown].text}
      >
        {panel ? (
          <>
            <SheetNote text={panels[panel].text} />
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
