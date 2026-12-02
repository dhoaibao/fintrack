/** "Thêm giao dịch" of a screen's own header; holding it opens quick add. */
import { Button } from '@fintrack/ui';
import { Plus } from 'lucide-react';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { useLongPress } from './use-long-press.js';

export function AddTransactionButton() {
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const handlers = useLongPress(
    () => openAddTransaction(),
    () => openQuickAdd(),
  );
  return (
    <Button
      title="Bấm giữ để nhập nhanh"
      {...handlers}
      className="touch-manipulation select-none [-webkit-touch-callout:none]"
    >
      <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
      Thêm giao dịch
    </Button>
  );
}
