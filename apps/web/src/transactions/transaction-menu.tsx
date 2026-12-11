/** The ⋯ menu of one transaction, on a row and in its detail (ADR-062). */
import { Button, Menu, useCopy, type MenuItem } from '@fintrack/ui';
import { Ellipsis, Pencil, Repeat, Split, Trash2 } from 'lucide-react';
import { TRANSACTION_MENU_COPY } from './copy.js';

/** What can be done with the transaction; what is left out is not offered. */
export interface TransactionActions {
  onEdit?: () => void;
  onDuplicate?: () => void;
  onMakeRule?: () => void;
  onDelete?: () => void;
}

function itemsOf(
  { onEdit, onDuplicate, onMakeRule, onDelete }: TransactionActions,
  copy: (typeof TRANSACTION_MENU_COPY)['vi'],
): MenuItem[] {
  const items: MenuItem[] = [];
  if (onEdit) {
    items.push({
      key: 'edit',
      label: copy.edit,
      icon: <Pencil />,
      onSelect: onEdit,
    });
  }
  if (onDuplicate) {
    items.push({
      key: 'duplicate',
      label: copy.duplicate,
      icon: <Split />,
      onSelect: onDuplicate,
    });
  }
  if (onMakeRule) {
    items.push({
      key: 'rule',
      label: copy.makeRule,
      icon: <Repeat />,
      onSelect: onMakeRule,
    });
  }
  if (onDelete) {
    items.push({
      key: 'remove',
      label: copy.remove,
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
  const copy = useCopy(TRANSACTION_MENU_COPY);
  return (
    <Menu
      label={copy.row}
      items={itemsOf(actions, copy)}
      trigger={
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={copy.row}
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
  const copy = useCopy(TRANSACTION_MENU_COPY);
  const items = itemsOf(actions, copy);
  if (items.length === 0) return null;
  return (
    <Menu
      label={copy.detail}
      items={items}
      trigger={
        <Button
          variant="secondary"
          size={large ? 'icon-lg' : 'icon-sm'}
          aria-label={copy.detail}
          disabled={disabled}
          className={large ? '[&_svg]:size-[17px]' : undefined}
        >
          <Ellipsis aria-hidden="true" strokeWidth={2} />
        </Button>
      }
    />
  );
}
