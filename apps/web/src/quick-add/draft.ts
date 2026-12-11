import {
  isoDateSchema,
  type Category,
  type ParsedTx,
  type PendingItem,
  type PendingListItem,
  type QuickAddParse,
  type SaveQuickAddItem,
  type Language,
} from '@fintrack/shared';
import { ITEM_COPY } from './copy.js';

/** One item of a parse as the user is editing it. */
export interface DraftItem {
  /** The position of the item in the parse. */
  index: number;
  /** The part of the sentence that the item was read from. */
  text: string;
  parsed: ParsedTx;
  /** The chosen option of the question. */
  option: number | null;
  kind: ParsedTx['kind'];
  amount: bigint | null;
  title: string | null;
  categoryId: string | null;
  walletId: string | null;
  occurredAt: string;
  /**
   * The split of the item as an expense. An income has none (`splitOf`), and
   * gets this one back when it is an expense again.
   */
  split: ParsedTx['split'];
  /** Whether the user has changed or answered anything. */
  touched: boolean;
}

export function toDraft(
  { text, parsed }: QuickAddParse['items'][number],
  index: number,
): DraftItem {
  return {
    index,
    text,
    parsed,
    option: null,
    kind: parsed.kind,
    amount: parsed.amount,
    title: parsed.merchant,
    categoryId: parsed.categoryId,
    walletId: parsed.walletId,
    occurredAt: parsed.occurredAt,
    split: parsed.split,
    touched: false,
  };
}

/** The split that the item has now: only an expense can have one. */
export function splitOf(draft: DraftItem): DraftItem['split'] {
  return draft.kind === 'expense' ? draft.split : null;
}

export function chooseOption(draft: DraftItem, option: number): DraftItem {
  const values = draft.parsed.question?.options[option]?.values;
  if (!values) return draft;
  // The schema keeps only the fields that an option sets.
  const { merchant, ...fields } = values;
  return {
    ...draft,
    ...fields,
    ...(merchant !== undefined && { title: merchant }),
    option,
    touched: true,
  };
}

export function setCategory(draft: DraftItem, category: Category): DraftItem {
  return {
    ...draft,
    categoryId: category.id,
    kind: category.kind,
    touched: true,
  };
}

export function setAmount(draft: DraftItem, amount: bigint | null): DraftItem {
  return { ...draft, amount, touched: true };
}

export function setWallet(draft: DraftItem, walletId: string): DraftItem {
  return { ...draft, walletId, touched: true };
}

/** Keeps the date it has when `date` is not one, as a cleared field is not. */
export function setDate(draft: DraftItem, date: string): DraftItem {
  if (!isoDateSchema.safeParse(date).success || date.startsWith('0000')) {
    return draft;
  }
  return { ...draft, occurredAt: date, touched: true };
}

export function needsAnswer(draft: DraftItem): boolean {
  return draft.parsed.question !== null && draft.option === null;
}

export function amountError(
  draft: DraftItem,
  language: Language = 'vi',
): string | null {
  const { amount } = draft;
  const split = splitOf(draft);
  return amount !== null && split !== null && amount > split.totalAmount
    ? ITEM_COPY[language].overSplit
    : null;
}

/** Whether the item can be saved as it is. */
export function isReady(draft: DraftItem): boolean {
  return (
    draft.amount !== null &&
    draft.categoryId !== null &&
    draft.walletId !== null &&
    !needsAnswer(draft) &&
    amountError(draft) === null
  );
}

export interface ConfidenceBadge {
  tone: 'certain' | 'likely' | 'confirm';
  label: string;
}

/** Null for an uncertain item that the user has completed (ADR-017). */
export function confidenceBadge(
  draft: DraftItem,
  language: Language = 'vi',
): ConfidenceBadge | null {
  const copy = ITEM_COPY[language];
  const confirm: ConfidenceBadge = {
    tone: 'confirm',
    label: copy.needsConfirm,
  };
  if (!isReady(draft)) return confirm;
  const percent = Math.round(draft.parsed.confidence * 100);
  if (percent >= 90) {
    return { tone: 'certain', label: copy.certain(percent) };
  }
  if (percent >= 70) return { tone: 'likely', label: copy.likely(percent) };
  return draft.touched ? null : confirm;
}

/**
 * The items that needed confirmation when parsed come first. It looks only at
 * the parse, so that no card moves while the user fills it in.
 */
export function confirmationFirst(drafts: readonly DraftItem[]): DraftItem[] {
  const rank = ({ parsed }: DraftItem) =>
    parsed.question !== null ||
    parsed.amount === null ||
    parsed.categoryId === null ||
    parsed.walletId === null ||
    Math.round(parsed.confidence * 100) < 70
      ? 0
      : 1;
  return [...drafts].sort((a, b) => rank(a) - rank(b));
}

/** What saving will record, and how many items it still waits for. */
export function summarize(drafts: readonly DraftItem[]) {
  let expense = 0n;
  let waiting = 0;
  for (const draft of drafts) {
    if (!isReady(draft)) waiting += 1;
    else if (draft.kind === 'expense') expense += draft.amount ?? 0n;
  }
  return { expense, waiting };
}

/** Whether answering this item's question is all that the save still needs. */
export function isLastQuestion(
  draft: DraftItem,
  drafts: readonly DraftItem[],
): boolean {
  return (
    needsAnswer(draft) &&
    draft.categoryId !== null &&
    draft.walletId !== null &&
    drafts.every((other) => other.index === draft.index || isReady(other))
  );
}

/** Only for an item that `isReady`. */
export function toSaveItem(draft: DraftItem): SaveQuickAddItem {
  return {
    index: draft.index,
    option: draft.option,
    kind: draft.kind,
    amount: draft.amount!,
    title: draft.title,
    categoryId: draft.categoryId!,
    walletId: draft.walletId!,
    occurredAt: draft.occurredAt,
    split: splitOf(draft),
  };
}

/** An item that is not ready, as it waits in the pending list. */
export function toPendingItem(draft: DraftItem): PendingItem {
  return {
    index: draft.index,
    option: draft.option,
    kind: draft.kind,
    amount: draft.amount,
    title: draft.title,
    categoryId: draft.categoryId,
    walletId: draft.walletId,
    occurredAt: draft.occurredAt,
    split: splitOf(draft),
  };
}

/** A waiting item as the user left it, with an empty field left empty. */
export function draftFromPending(item: PendingListItem): DraftItem {
  return {
    index: item.index,
    text: item.text,
    parsed: item.parsed,
    option: item.option,
    kind: item.kind,
    amount: item.amount,
    title: item.title,
    categoryId: item.categoryId,
    walletId: item.walletId,
    occurredAt: item.occurredAt,
    split: item.split,
    touched: true,
  };
}

/** What confirming a waiting item sends. Only for an item that `isReady`. */
export function toConfirmInput(draft: DraftItem) {
  const { index, ...input } = toSaveItem(draft);
  void index;
  return input;
}

/** The ready items of a parse, and the others, which can wait. */
export function splitDrafts(drafts: readonly DraftItem[]) {
  return {
    ready: drafts.filter(isReady),
    unready: drafts.filter((draft) => !isReady(draft)),
  };
}
