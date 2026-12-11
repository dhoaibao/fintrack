import { Calendar as CalendarIcon } from 'lucide-react';
import { useState } from 'react';
import { formatRange, rangePresets, type DateRange } from '../lib/calendar.js';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy, useLanguage } from '../lib/language.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { Button } from './button.js';
import { Chip } from './chip.js';
import {
  Calendar,
  PickerField,
  popoverAction,
  popoverFooter,
  type PickerFieldProps,
} from './date-picker-calendar.js';

export type { DateRange };

export type DateRangePickerProps = Omit<
  PickerFieldProps,
  'text' | 'icon' | 'placeholder'
> & {
  /** "YYYY-MM-DD" in the time zone of the workspace (ADR-002). */
  today: string;
  value?: DateRange | null;
  defaultValue?: DateRange | null;
  /** Only the apply and the clear buttons call it. */
  onValueChange?: (value: DateRange | null) => void;
  placeholder?: string;
};

type Draft = { from: string; to: string | null };

/** The field of the redesign that picks a range of days. */
export function DateRangePicker({
  today,
  value,
  defaultValue,
  onValueChange,
  ...field
}: DateRangePickerProps) {
  const language = useLanguage();
  const copy = useCopy(UI_COPY);
  const [open, setOpen] = useState(false);
  const [ownValue, setOwnValue] = useState(defaultValue ?? null);
  const chosen = value === undefined ? ownValue : value;
  const [draft, setDraft] = useState<Draft | null>(chosen);
  const [cursor, setCursor] = useState(chosen?.to ?? today);
  const phone = usePhoneViewport();

  function changeOpen(next: boolean) {
    if (next) {
      setDraft(chosen);
      setCursor(chosen?.to ?? today);
    }
    setOpen(next);
  }

  function commit(range: DateRange | null) {
    setOpen(false);
    setOwnValue(range);
    onValueChange?.(range);
  }

  // The first press starts a range, and the second ends it in either order.
  function pick(date: string) {
    setCursor(date);
    if (!draft || draft.to !== null) return setDraft({ from: date, to: null });
    setDraft(
      date < draft.from
        ? { from: date, to: draft.from }
        : { from: draft.from, to: date },
    );
  }

  // One day picked is a range of that day.
  const apply = () =>
    draft && commit({ from: draft.from, to: draft.to ?? draft.from });

  const size = phone ? 'lg' : 'sm';
  const height = phone ? undefined : popoverAction;
  const actions = (
    <>
      <Button
        variant="ghost"
        size={size}
        className={height}
        onClick={() => commit(null)}
      >
        {copy.clear}
      </Button>
      <Button
        size={size}
        className={height}
        disabled={draft === null}
        onClick={apply}
      >
        {copy.apply}
      </Button>
    </>
  );

  return (
    <PickerField
      {...field}
      icon={CalendarIcon}
      text={chosen === null ? null : formatRange(chosen)}
      open={open}
      onOpenChange={changeOpen}
      popoverClassName="w-70"
      footer={phone ? actions : undefined}
    >
      <div
        className={cn(
          'flex flex-wrap gap-x-1.5 gap-y-1.5 pb-2.5',
          phone ? 'gap-y-4 pt-1' : 'px-1 pt-1',
        )}
      >
        {rangePresets(today, language).map(({ label, range }) => (
          <Chip
            key={label}
            selected={draft?.from === range.from && draft.to === range.to}
            onClick={() => {
              setDraft(range);
              setCursor(range.to);
            }}
          >
            {label}
          </Chip>
        ))}
      </div>
      <Calendar
        cursor={cursor}
        onCursorChange={setCursor}
        today={today}
        range={draft ?? { from: '', to: null }}
        onPick={pick}
      />
      {phone ? null : (
        <div className={cn(popoverFooter, 'justify-end')}>{actions}</div>
      )}
    </PickerField>
  );
}
