import { Calendar as CalendarIcon } from 'lucide-react';
import { useState } from 'react';
import { addDays, formatDate, formatDayMonth } from '../lib/calendar.js';
import { usePhoneViewport } from '../lib/use-phone-viewport.js';
import { cn } from '../lib/cn.js';
import { UI_COPY } from '../lib/copy.js';
import { useCopy } from '../lib/language.js';
import { Button } from './button.js';
import { Chip } from './chip.js';
import {
  Calendar,
  PickerField,
  popoverFooter,
  type DayMark,
  type PickerFieldProps,
} from './date-picker-calendar.js';

export type DatePickerProps = Omit<
  PickerFieldProps,
  'text' | 'icon' | 'placeholder'
> & {
  /** "YYYY-MM-DD" in the time zone of the workspace (ADR-002). */
  today: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  marks?: readonly DayMark[];
  placeholder?: string;
  /** What the field or the chip reads for a day, instead of "dd/mm/yyyy". */
  formatValue?: (date: string) => string;
};

/**
 * The field of the redesign that picks one day. A popover picks on the first
 * press; a sheet on a phone holds the day until it is confirmed.
 */
export function DatePicker({
  today,
  value,
  defaultValue,
  onValueChange,
  marks,
  formatValue = formatDate,
  ...field
}: DatePickerProps) {
  const copy = useCopy(UI_COPY);
  const [open, setOpen] = useState(false);
  const [ownValue, setOwnValue] = useState(defaultValue ?? null);
  const chosen = value === undefined ? ownValue : value;
  const [held, setHeld] = useState(chosen ?? today);
  const [cursor, setCursor] = useState(chosen ?? today);
  const phone = usePhoneViewport();
  const yesterday = addDays(today, -1);
  const shown = phone ? held : chosen;

  function changeOpen(next: boolean) {
    if (next) {
      // A sheet opens on a day it can confirm.
      setHeld(chosen ?? today);
      setCursor(chosen ?? today);
    }
    setOpen(next);
  }

  function commit(date: string) {
    setOpen(false);
    if (date === chosen) return;
    setOwnValue(date);
    onValueChange?.(date);
  }

  function pick(date: string) {
    if (!phone) return commit(date);
    setHeld(date);
    setCursor(date);
  }

  const chips = (
    <>
      {[
        { label: copy.today, date: today },
        { label: copy.yesterday, date: yesterday },
      ].map(({ label, date }) => (
        <Chip key={label} selected={shown === date} onClick={() => pick(date)}>
          {label}
        </Chip>
      ))}
    </>
  );
  const calendar = (
    <Calendar
      cursor={cursor}
      onCursorChange={setCursor}
      today={today}
      selected={shown}
      marks={marks}
      onPick={pick}
    />
  );

  return (
    <PickerField
      {...field}
      icon={CalendarIcon}
      text={chosen === null ? null : formatValue(chosen)}
      open={open}
      onOpenChange={changeOpen}
      popoverClassName="w-70"
      footer={
        phone ? (
          <>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setOpen(false)}
            >
              {copy.cancel}
            </Button>
            <Button size="lg" onClick={() => commit(held)}>
              {copy.pick(formatDayMonth(held))}
            </Button>
          </>
        ) : undefined
      }
    >
      {phone ? (
        <div className="flex flex-col gap-3">
          {/* The padding keeps the reach of a chip inside the box that scrolls. */}
          <div className="flex flex-wrap gap-x-1.5 gap-y-4 pt-1">
            {chips}
            {/* Marks a day that is neither of the two before it. */}
            <Chip
              selected={held !== today && held !== yesterday}
              onClick={(event) =>
                event.currentTarget
                  .closest('[role="dialog"]')
                  ?.querySelector<HTMLElement>('[data-cursor]')
                  ?.focus()
              }
            >
              {copy.chooseDate}
            </Chip>
          </div>
          <div>{calendar}</div>
        </div>
      ) : (
        <>
          {calendar}
          <div className={cn(popoverFooter, 'gap-1.5 px-1')}>{chips}</div>
        </>
      )}
    </PickerField>
  );
}
