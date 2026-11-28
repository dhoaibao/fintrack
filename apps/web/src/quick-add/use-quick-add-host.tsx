import type { Category, Transaction, Wallet } from '@fintrack/shared';
import { useToast } from '@fintrack/ui';
import { useNavigate } from '@tanstack/react-router';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getTodayIsoDate } from '../lib/date.js';
import { useUndoQuickAddMutation } from '../lib/workspace.js';
import { describeQuickAddError } from './errors.js';
import { QuickAdd, type UnknownSave } from './quick-add.js';

// As long as the toast offers to undo.
const HIGHLIGHT_MS = 8000;

/** The transactions that quick add has just saved. */
export interface QuickSave {
  /** Grows with each save, so that two of them can be told apart. */
  seq: number;
  ids: ReadonlySet<string>;
  /** The month of the newest one, as YYYY-MM in the workspace timezone. */
  monthKey: string;
}

/**
 * Opens S02 and looks after what outlives it: the toast, undo, which rows are
 * new, and a sentence that was typed and not saved.
 */
export function useQuickAddHost({
  workspaceId,
  timezone,
  wallets,
  categories,
  preparing,
  prepareError,
  onRetryPrepare,
}: {
  workspaceId: string | null;
  timezone: string;
  wallets: readonly Wallet[];
  categories: readonly Category[];
  preparing: boolean;
  prepareError: string | null;
  onRetryPrepare: () => void;
}): {
  openQuickAdd: (text?: string) => void;
  lastQuickSave: QuickSave | null;
  element: ReactNode;
} {
  const { toast } = useToast();
  const navigate = useNavigate();
  const undoMutation = useUndoQuickAddMutation(workspaceId ?? '');
  // Null while S02 is closed. A new `key` starts it over.
  const [opening, setOpening] = useState<{
    key: number;
    text: string;
    unknownSave: UnknownSave | null;
  } | null>(null);
  const openings = useRef(0);
  const unsentText = useRef('');
  const unknownSave = useRef<UnknownSave | null>(null);
  const [lastQuickSave, setLastQuickSave] = useState<QuickSave | null>(null);
  const saves = useRef(0);
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(highlightTimer.current), []);

  const openQuickAdd = useCallback((text?: string) => {
    openings.current += 1;
    unsentText.current = text ?? unsentText.current;
    setOpening({
      key: openings.current,
      text: unsentText.current,
      unknownSave: unknownSave.current,
    });
  }, []);

  function finish() {
    unsentText.current = '';
    unknownSave.current = null;
    setOpening(null);
  }

  function offerUndo(title: string, parseId: string, count: number) {
    toast({ title, undo: () => void undo(parseId, count) });
  }

  async function undo(parseId: string, count: number) {
    try {
      await undoMutation.mutateAsync(parseId);
      setLastQuickSave(null);
      toast({ tone: 'compact', title: `Đã hoàn tác ${count} giao dịch` });
    } catch (cause) {
      toast({
        tone: 'error',
        title: 'Hoàn tác thất bại',
        description: describeQuickAddError(cause),
        action: {
          label: 'Thử lại',
          onClick: () => void undo(parseId, count),
        },
      });
    }
  }

  function handleSaved(parseId: string, transactions: Transaction[]) {
    finish();
    const newest = transactions
      .map(({ occurredAt }) => getTodayIsoDate(timezone, new Date(occurredAt)))
      .sort()
      .at(-1);
    if (newest) {
      saves.current += 1;
      setLastQuickSave({
        seq: saves.current,
        ids: new Set(transactions.map(({ id }) => id)),
        monthKey: newest.slice(0, 7),
      });
      clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(
        () => setLastQuickSave(null),
        HIGHLIGHT_MS,
      );
    }
    const count = transactions.length;
    offerUndo(`Đã lưu ${count} giao dịch`, parseId, count);
    void navigate({ to: '/transactions', search: {} });
  }

  const element = opening ? (
    <QuickAdd
      key={opening.key}
      initialText={opening.text}
      unknownSave={opening.unknownSave}
      onUnknownSave={(save) => {
        unknownSave.current = save;
      }}
      onTextChange={(text) => {
        unsentText.current = text;
      }}
      onClose={() => setOpening(null)}
      onSaved={handleSaved}
      onAlreadySaved={(parseId, count) => {
        finish();
        // The save that went unanswered can still be undone.
        offerUndo('Lần nhập này đã được lưu trước đó', parseId, count);
      }}
      workspaceId={workspaceId}
      timezone={timezone}
      wallets={wallets}
      categories={categories}
      preparing={preparing}
      prepareError={prepareError}
      onRetryPrepare={onRetryPrepare}
    />
  ) : null;

  return { openQuickAdd, lastQuickSave, element };
}
