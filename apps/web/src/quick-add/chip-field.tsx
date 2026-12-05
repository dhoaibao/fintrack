import { DatePicker, Select, type SelectProps } from '@fintrack/ui';
import type { LucideIcon } from 'lucide-react';

// The chips of an item open the pickers of the product (ADR-071).

export function SelectChip({
  Icon,
  onChange,
  ...select
}: Pick<
  SelectProps,
  'id' | 'label' | 'placeholder' | 'value' | 'options' | 'action'
> & {
  Icon: LucideIcon;
  onChange: (value: string) => void;
}) {
  return <Select {...select} chipIcon={Icon} onValueChange={onChange} />;
}

export function DateChip({
  label,
  today,
  value,
  formatValue,
  onChange,
}: {
  label: string;
  /** "YYYY-MM-DD" in the time zone of the workspace. */
  today: string;
  value: string;
  /** What the chip reads for a day. */
  formatValue: (date: string) => string;
  onChange: (date: string) => void;
}) {
  return (
    <DatePicker
      chip
      label={label}
      today={today}
      value={value}
      formatValue={formatValue}
      onValueChange={onChange}
    />
  );
}
