/**
 * "Mua trả sau": a purchase on a Trả sau in installments, in one save (ADR-077).
 * The dates follow the bill day; the amounts start as an even split, and each
 * stays as the owner edits it.
 */
import {
  installmentDates,
  PURCHASE_INSTALLMENT_COUNTS,
  splitEvenly,
  SYSTEM_NAMES,
  type Category,
  type Debt,
} from '@fintrack/shared';
import {
  DatePicker,
  Input,
  MoneyInput,
  Select,
  cn,
  useCopy,
} from '@fintrack/ui';
import { useState, type FormEvent } from 'react';
import { money } from '../goals/copy.js';
import { buyOnDebt } from '../lib/api.js';
import { categoryOption } from '../shell/form-overlay.js';
import { PURCHASE_COPY, SCHEDULE_COPY } from './copy.js';
import { FormButtons, FormError, type Save } from './form-parts.js';

/**
 * The default category a fee goes to, found by the name it is stored under,
 * which is in either language whatever the display language (ADR-090).
 */
const FEE_CATEGORY_NAMES: readonly string[] = Object.values(
  SYSTEM_NAMES.installmentFee,
);

/** Each line has a key of its own, which no other line or opening reuses. */
let lastKey = 0;
const newKey = () => (lastKey += 1);

interface Line {
  key: number;
  dueOn: string | null;
  amount: bigint | null;
  /** Typed by the owner, so a new price or count leaves it as it is. */
  dateEdited: boolean;
  amountEdited: boolean;
}

/** The lines for a price, a count, and a completion date. */
function rebuild(
  previous: readonly Line[],
  price: bigint | null,
  count: number,
  dates: readonly string[],
): Line[] {
  const amounts = price !== null && price > 0n ? splitEvenly(price, count) : [];
  return Array.from({ length: count }, (_, index) => {
    const old = previous[index];
    return {
      key: old?.key ?? newKey(),
      dueOn: old?.dateEdited ? old.dueOn : (dates[index] ?? old?.dueOn ?? null),
      dateEdited: old?.dateEdited ?? false,
      amount: old?.amountEdited ? old.amount : (amounts[index] ?? null),
      amountEdited: old?.amountEdited ?? false,
    };
  });
}

export function PurchaseForm({
  workspaceId,
  debt,
  categories,
  today,
  pending,
  save,
  onClose,
}: {
  workspaceId: string;
  debt: Debt;
  categories: readonly Category[];
  today: string;
  pending: boolean;
  save: Save;
  onClose: () => void;
}) {
  const copy = useCopy(PURCHASE_COPY);
  const schedule = useCopy(SCHEDULE_COPY);
  const billDay =
    debt.statementDay === 14 || debt.statementDay === 24
      ? debt.statementDay
      : null;
  const datesFor = (completedOn: string | null, count: number) =>
    billDay && completedOn ? installmentDates(completedOn, billDay, count) : [];
  const expenses = categories.filter((category) => category.kind === 'expense');
  const feeDefault = expenses.find((category) =>
    FEE_CATEGORY_NAMES.includes(category.name),
  )?.id;

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [feeCategoryId, setFeeCategoryId] = useState(feeDefault ?? '');
  const [price, setPrice] = useState<bigint | null>(null);
  const [completedOn, setCompletedOn] = useState<string | null>(today);
  const [count, setCount] = useState(1);
  const [lines, setLines] = useState<Line[]>(() =>
    rebuild([], null, 1, datesFor(today, 1)),
  );
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function change(next: {
    price?: bigint | null;
    count?: number;
    completedOn?: string | null;
  }) {
    setFormError(null);
    const nextPrice = next.price !== undefined ? next.price : price;
    const nextCount = next.count ?? count;
    const nextDate =
      next.completedOn !== undefined ? next.completedOn : completedOn;
    setLines((previous) =>
      rebuild(previous, nextPrice, nextCount, datesFor(nextDate, nextCount)),
    );
  }

  function editLine(key: number, changes: Partial<Line>) {
    setFormError(null);
    setLines((previous) =>
      previous.map((line) =>
        line.key === key ? { ...line, ...changes } : line,
      ),
    );
  }

  const seen = new Map<string, number>();
  const dateProblems = lines.map((line) => {
    if (line.dueOn === null) return null;
    if (line.dueOn < today) return schedule.datePast;
    const earlier = seen.get(line.dueOn);
    seen.set(line.dueOn, (earlier ?? 0) + 1);
    return earlier !== undefined ? copy.dateTaken : null;
  });
  const total = lines.reduce((sum, line) => sum + (line.amount ?? 0n), 0n);
  const fee = price !== null && total > price ? total - price : 0n;
  const belowPrice =
    price !== null && price > 0n && lines.every((line) => line.amount !== null)
      ? total < price
      : false;
  const completedLater = completedOn !== null && completedOn > today;
  const trimmed = title.trim();
  const incomplete =
    !trimmed ||
    trimmed.length > 80 ||
    !categoryId ||
    price === null ||
    price <= 0n ||
    completedOn === null ||
    lines.some(
      (line) =>
        line.dueOn === null || line.amount === null || line.amount <= 0n,
    );
  const wrong =
    belowPrice || completedLater || dateProblems.some((each) => each !== null);
  const chosenFee = feeCategoryId || categoryId;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (pending || incomplete || wrong) return;
    setFormError(null);
    const refusal = await save(
      () =>
        buyOnDebt(workspaceId, debt.id, {
          title: trimmed,
          categoryId,
          ...(fee > 0n && { feeCategoryId: chosenFee }),
          price: price!,
          completedOn: completedOn!,
          installments: lines.map((line) => ({
            dueOn: line.dueOn!,
            amount: line.amount!,
          })),
        }),
      copy.saved,
    );
    if (!refusal) return;
    if ('line' in refusal) setFormError(refusal.line);
    else {
      setErrors(refusal.fields);
      setFormError(Object.values(refusal.fields)[0] ?? null);
    }
  }

  /** A server's refusal of a field holds only until the field changes. */
  function dropError(field: string) {
    setErrors((shown) => {
      const rest = { ...shown };
      delete rest[field];
      return rest;
    });
    setFormError(null);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <Input
          label={copy.item}
          value={title}
          maxLength={80}
          autoFocus
          error={
            touched && (!trimmed || trimmed.length > 80)
              ? copy.itemError
              : undefined
          }
          onChange={(event) => {
            setTitle(event.target.value);
            setFormError(null);
          }}
        />
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-3">
          <Select
            label={copy.category}
            placeholder={copy.categoryEmpty}
            options={expenses.map(categoryOption)}
            value={categoryId || null}
            disabled={pending}
            error={
              errors.categoryId ??
              (touched && !categoryId ? copy.categoryError : undefined)
            }
            onValueChange={(value) => {
              setCategoryId(value);
              dropError('categoryId');
            }}
          />
          <MoneyInput
            className="border border-border"
            label={copy.price}
            kind="expense"
            value={price}
            disabled={pending}
            error={
              touched && (price === null || price <= 0n)
                ? copy.priceError
                : undefined
            }
            onValueChange={(next) => {
              setPrice(next);
              change({ price: next });
            }}
          />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-3">
          <div className="flex flex-col gap-1.5">
            <DatePicker
              label={copy.completedOn}
              today={today}
              value={completedOn}
              error={completedLater ? copy.completedLater : undefined}
              disabled={pending}
              onValueChange={(next) => {
                setCompletedOn(next);
                change({ completedOn: next });
              }}
            />
            <p className="text-caption leading-[17px] font-medium text-text-muted">
              {copy.completedHint}
            </p>
          </div>
          <Select
            label={copy.count}
            options={PURCHASE_INSTALLMENT_COUNTS.map((each) => ({
              value: String(each),
              label: copy.countOption(each),
            }))}
            value={String(count)}
            disabled={pending}
            onValueChange={(value) => {
              const next = Number(value);
              setCount(next);
              change({ count: next });
            }}
          />
        </div>

        <ul className="flex flex-col gap-3">
          {lines.map((line, index) => (
            <li
              key={line.key}
              role="group"
              aria-label={schedule.line(index + 1)}
              className="flex flex-col gap-3 rounded-notice border border-border p-3"
            >
              <span className="text-small font-semibold text-text-2">
                {schedule.line(index + 1)}
              </span>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <DatePicker
                  label={schedule.date}
                  today={today}
                  value={line.dueOn}
                  error={dateProblems[index] ?? undefined}
                  disabled={pending}
                  onValueChange={(dueOn) =>
                    editLine(line.key, { dueOn, dateEdited: true })
                  }
                />
                <MoneyInput
                  className="border border-border"
                  label={schedule.amount}
                  kind="transfer"
                  value={line.amount}
                  disabled={pending}
                  error={
                    touched && (line.amount === null || line.amount <= 0n)
                      ? schedule.amountError
                      : undefined
                  }
                  onValueChange={(amount) =>
                    editLine(line.key, { amount, amountEdited: true })
                  }
                />
              </div>
            </li>
          ))}
        </ul>
        {billDay === null ? (
          <p className="text-caption leading-[17px] font-medium text-text-muted">
            {copy.noBillDay}
          </p>
        ) : null}

        <dl className="flex flex-col gap-2 text-small leading-[19px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-2">{copy.total}</dt>
            <dd className="font-semibold text-text tabular-nums">
              {money(total)}
            </dd>
          </div>
          {fee > 0n ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-text-2">{copy.fee}</dt>
              <dd className="font-semibold text-text tabular-nums">
                {money(fee)}
              </dd>
            </div>
          ) : null}
        </dl>
        {belowPrice ? (
          <p className={cn('text-small leading-[19px] text-danger')}>
            {copy.belowPrice}
          </p>
        ) : null}
        {fee > 0n ? (
          <Select
            label={copy.feeCategory}
            placeholder={copy.categoryEmpty}
            options={expenses.map(categoryOption)}
            value={chosenFee || null}
            disabled={pending}
            error={errors.feeCategoryId}
            onValueChange={(value) => {
              setFeeCategoryId(value);
              dropError('feeCategoryId');
            }}
          />
        ) : null}
        {formError ? <FormError>{formError}</FormError> : null}
      </fieldset>
      <FormButtons
        submit={copy.save}
        pending={pending}
        disabled={incomplete || wrong}
        onCancel={onClose}
      />
    </form>
  );
}
