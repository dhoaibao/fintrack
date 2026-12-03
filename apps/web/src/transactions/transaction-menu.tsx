/** The ⋯ menu of one transaction, on a row and in its detail (ADR-062). */
import { Button, Menu, type MenuItem } from '@fintrack/ui';
import { Ellipsis, Pencil, Repeat, Split, Trash2 } from 'lucide-react';

export const TRANSACTION_MENU_COPY = {
  row: 'Thao tác',
  detail: 'Thao tác khác',
  edit: 'Sửa',
  duplicate: 'Nhân bản',
  makeRule: 'Tạo lịch định kỳ',
  remove: 'Xóa giao dịch',
} as const;

/** What can be done with the transaction; what is left out is not offered. */
export interface TransactionActions {
  onEdit?: () => void;
  onDuplicate?: () => void;
  onMakeRule?: () => void;
  onDelete?: () => void;
}

function itemsOf({
  onEdit,
  onDuplicate,
  onMakeRule,
  onDelete,
}: TransactionActions): MenuItem[] {
  const items: MenuItem[] = [];
  if (onEdit) {
    items.push({
      key: 'edit',
      label: TRANSACTION_MENU_COPY.edit,
      icon: <Pencil />,
      onSelect: onEdit,
    });
  }
  if (onDuplicate) {
    items.push({
      key: 'duplicate',
      label: TRANSACTION_MENU_COPY.duplicate,
      icon: <Split />,
      onSelect: onDuplicate,
    });
  }
  if (onMakeRule) {
    items.push({
      key: 'rule',
      label: TRANSACTION_MENU_COPY.makeRule,
      icon: <Repeat />,
      onSelect: onMakeRule,
    });
  }
  if (onDelete) {
    items.push({
      key: 'remove',
      label: TRANSACTION_MENU_COPY.remove,
      icon: <Trash2 />,
      danger: true,
      separatorBefore: true,
      onSelect: onDelete,
    });
  }
  return items;
}

/** The 28px button at the end of a row, with a wider area for a finger. */
export function RowMenu({
  disabled,
  className,
  ...actions
}: TransactionActions & { disabled: boolean; className?: string }) {
  return (
    <Menu
      label={TRANSACTION_MENU_COPY.row}
      items={itemsOf(actions)}
      trigger={
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={TRANSACTION_MENU_COPY.row}
          disabled={disabled}
          className={className}
        >
          <Ellipsis aria-hidden="true" strokeWidth={2} />
        </Button>
      }
    />
  );
}

/** Beside the drawn buttons of the detail; `large` is the phone's 44px. */
export function DetailMenu({
  disabled,
  large = false,
  ...actions
}: TransactionActions & { disabled: boolean; large?: boolean }) {
  const items = itemsOf(actions);
  if (items.length === 0) return null;
  return (
    <Menu
      label={TRANSACTION_MENU_COPY.detail}
      items={items}
      trigger={
        <Button
          variant="secondary"
          size={large ? 'icon-lg' : 'icon-sm'}
          aria-label={TRANSACTION_MENU_COPY.detail}
          disabled={disabled}
          className={large ? '[&_svg]:size-[17px]' : undefined}
        >
          <Ellipsis aria-hidden="true" strokeWidth={2} />
        </Button>
      }
    />
  );
}
