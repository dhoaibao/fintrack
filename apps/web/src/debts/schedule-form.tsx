/** The editor of a debt's payment schedule: the whole list in one save (ADR-074). */
import {
  MAX_SCHEDULE_ENTRIES,
  type Debt,
  type DebtScheduleInput,
} from '@fintrack/shared';
import { Button, DatePicker, MoneyInput, cn, useCopy } from '@fintrack/ui';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { setDebtSchedule } from '../lib/api.js';
import { SCHEDULE_COPY } from './copy.js';
import { FormButtons, FormError, type Save } from './form-parts.js';

/** Each line has a key of its own, which no other line or opening reuses. */
let lastKey = 0;
const newKey = () => (lastKey += 1);

interface Line {
  key: number;
  dueOn: string | null;
  amount: bigint | null;
  /** The money field was typed in, so its fault is worth saying. */
  amountTouched: boolean;
}

/** The faults of the dates, by line: a repeated one and a past one. */
function dateProblems(
  lines: readonly Line[],
  today: string,
  copy: { datePast: string; dateTaken: string },
) {
  const count = new Map<string, number>();
  for (const line of lines) {
    if (line.dueOn) count.set(line.dueOn, (count.get(line.dueOn) ?? 0) + 1);
  }
  return lines.map((line) =>
    line.dueOn === null
      ? null
      : line.dueOn < today
        ? copy.datePast
        : (count.get(line.dueOn) ?? 0) > 1
          ? copy.dateTaken
          : null,
  );
}

export function ScheduleForm({
  workspaceId,
  debt,
  today,
  pending,
  save,
  onClose,
}: {
  workspaceId: string;
  debt: Debt;
  today: string;
  pending: boolean;
  save: Save;
  onClose: () => void;
}) {
  const copy = useCopy(SCHEDULE_COPY);
  // Saving counts payments again from now, so a row that is covered is left
  // out, and one that is part paid starts at what is left of it.
  const [lines, setLines] = useState<Line[]>(() =>
    debt.schedule
      .filter((row) => row.left > 0n)
      .map((row) => ({
        key: newKey(),
        dueOn: row.dueOn,
        amount: row.left,
        amountTouched: false,
      })),
  );
  // Kept from the opening: a later read must not hide from the server that the
  // lines above are older than it.
  const [seenLeft] = useState(() =>
    debt.schedule.reduce((sum, row) => sum + row.left, 0n),
  );
  const [seenOwed] = useState(debt.owed);
  const [formError, setFormError] = useState<string | null>(null);

  const problems = dateProblems(lines, today, copy);
  const incomplete = lines.some(
    (line) => line.dueOn === null || line.amount === null || line.amount <= 0n,
  );
  const wrong = problems.some((problem) => problem !== null);
  // Nothing to save while there are no lines and none were there to clear.
  const nothing = lines.length === 0 && debt.schedule.length === 0;
  const full = lines.length >= MAX_SCHEDULE_ENTRIES;

  function change(key: number, changes: Partial<Line>) {
    setFormError(null);
    setLines((previous) =>
      previous.map((line) =>
        line.key === key ? { ...line, ...changes } : line,
      ),
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || incomplete || wrong || nothing) return;
    setFormError(null);
    const entries: DebtScheduleInput['entries'] = lines.map((line) => ({
      dueOn: line.dueOn!,
      amount: line.amount!,
    }));
    const refusal = await save(
      () =>
        setDebtSchedule(workspaceId, debt.id, { entries, seenLeft, seenOwed }),
      copy.saved,
    );
    if (!refusal) return;
    setFormError(
      'line' in refusal ? refusal.line : Object.values(refusal.fields)[0]!,
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <ul className="flex flex-col gap-3">
          {lines.map((line, index) => (
            <li
              key={line.key}
              role="group"
              aria-label={copy.line(index + 1)}
              className="flex flex-col gap-3 rounded-notice border border-border p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-small font-semibold text-text-2">
                  {copy.line(index + 1)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={copy.removeRow}
                  disabled={pending}
                  onClick={() =>
                    setLines((previous) =>
                      previous.filter((each) => each.key !== line.key),
                    )
                  }
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <DatePicker
                  label={copy.date}
                  today={today}
                  value={line.dueOn}
                  error={problems[index] ?? undefined}
                  disabled={pending}
                  onValueChange={(dueOn) => change(line.key, { dueOn })}
                />
                <MoneyInput
                  className="border border-border"
                  label={copy.amount}
                  kind="transfer"
                  value={line.amount}
                  disabled={pending}
                  error={
                    line.amountTouched &&
                    (line.amount === null || line.amount <= 0n)
                      ? copy.amountError
                      : undefined
                  }
                  onValueChange={(amount) =>
                    change(line.key, { amount, amountTouched: true })
                  }
                />
              </div>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={pending || full}
            onClick={() => {
              setFormError(null);
              setLines((previous) => [
                ...previous,
                {
                  key: newKey(),
                  dueOn: null,
                  amount: null,
                  amountTouched: false,
                },
              ]);
            }}
            className="max-md:h-11"
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {copy.addRow}
          </Button>
          <span
            className={cn(
              'text-caption leading-[17px] font-medium tabular-nums',
              full ? 'text-danger' : 'text-text-muted',
            )}
          >
            {full
              ? `${copy.cap} ${copy.counter(lines.length, MAX_SCHEDULE_ENTRIES)}`
              : copy.counter(lines.length, MAX_SCHEDULE_ENTRIES)}
          </span>
        </div>
        {formError ? <FormError>{formError}</FormError> : null}
      </fieldset>
      <FormButtons
        submit={copy.save}
        pending={pending}
        disabled={incomplete || wrong || nothing}
        onCancel={onClose}
      />
    </form>
  );
}
