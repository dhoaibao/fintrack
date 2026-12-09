import { parseVnMoney } from './money.js';
import { splitQuickInput } from './quick-input.js';
import type { CategoryKind } from './schemas/category.js';
import { isoDateSchema } from './schemas/common.js';
import { applySplitRules, type ParsedTx } from './schemas/parsed-tx.js';

export interface RuleContext {
  /** Today in the workspace timezone, as YYYY-MM-DD. */
  today: string;
  /** The active wallets in the workspace's order: the first is the default. */
  wallets: readonly { id: string; name: string }[];
  categories: readonly { id: string; kind: CategoryKind }[];
  merchantRules: readonly {
    pattern: string;
    categoryId: string;
    walletId: string | null;
    /**
     * The title the user saved with the rule. Typed words may lack diacritics, so
     * a rule that has one gives it as the merchant of the items it matches.
     */
    title?: string | null;
  }[];
}

// parseVnMoney reads nothing longer, so a longer run is not worth trying.
const MAX_AMOUNT_TEXT = 32;
const MAX_MERCHANT = 100;

// A number with neither a unit nor "đ": the words after it may say what it
// counts, in more spellings than a list could hold ("triệu", "trđ", "usd").
const NO_UNIT = /^[\d.]+$/;
// "2tr rưỡi" is half a million more than the amount that can be read.
const HALF = /^(rưỡi|rưởi|ruoi)(?!\p{L})/u;

function toWords(text: string): string[] {
  return text.split(/\s+/u).filter((word) => word !== '');
}

/** Words as they are compared: without regard to case or Unicode form. */
function toKeys(words: readonly string[]): string[] {
  return words.map((word) => word.normalize('NFC').toLowerCase());
}

/** Where the phrase appears as whole words in a row. */
function findPhrase(keys: readonly string[], phrase: string): number[] {
  const wanted = toKeys(toWords(phrase));
  if (wanted.length === 0) return [];
  return keys.flatMap((_key, start) =>
    wanted.every((word, offset) => keys[start + offset] === word)
      ? [start]
      : [],
  );
}

/** The form in which a merchant rule keeps its words and is matched. */
function toRulePattern(text: string): string {
  return toKeys(toWords(text)).join(' ');
}

function range(start: number, length: number): number[] {
  return Array.from({ length }, (_value, offset) => start + offset);
}

function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/** The wallets named in the item. Their words are taken before anything else. */
function readWallets(
  keys: readonly string[],
  wallets: RuleContext['wallets'],
  taken: Set<number>,
): string[] {
  const found: string[] = [];
  const positions: number[] = [];
  for (const { id, name } of wallets) {
    const length = toWords(name).length;
    const starts = findPhrase(keys, name);
    if (starts.length > 0) found.push(id);
    positions.push(...starts.flatMap((start) => range(start, length)));
  }
  // Marked afterwards, so that one name inside another is still found.
  positions.forEach((position) => taken.add(position));
  return found;
}

/** Every "chia N" with N from 2 to 100. */
function readSplits(keys: readonly string[], taken: Set<number>): number[] {
  const counts: number[] = [];
  keys.forEach((key, index) => {
    const next = keys[index + 1];
    if (key !== 'chia' || next === undefined || !/^[1-9]\d*$/.test(next)) {
      return;
    }
    const count = Number(next);
    if (count < 2 || count > 100) return;
    if (taken.has(index) || taken.has(index + 1)) return;
    taken.add(index).add(index + 1);
    counts.push(count);
  });
  return counts;
}

/** "hôm qua" alone means yesterday; anything else is today. */
function readDate(
  keys: readonly string[],
  today: string,
  taken: Set<number>,
): string {
  const take = (phrase: string): boolean => {
    const starts = findPhrase(keys, phrase).filter(
      (start) => !taken.has(start) && !taken.has(start + 1),
    );
    starts.forEach((start) => taken.add(start).add(start + 1));
    return starts.length > 0;
  };
  const saysToday = take('hôm nay');
  const saysYesterday = take('hôm qua');
  return saysYesterday && !saysToday ? dayBefore(today) : today;
}

/** The one amount in the words that are still free, if there is exactly one. */
function readAmount(
  words: readonly string[],
  keys: readonly string[],
  taken: Set<number>,
): bigint | null {
  const runs: { start: number; end: number; amount: bigint }[] = [];
  words.forEach((_word, start) => {
    let text = '';
    for (let end = start; end < words.length && !taken.has(end); end += 1) {
      text = end === start ? (words[end] ?? '') : `${text} ${words[end]}`;
      if (text.length > MAX_AMOUNT_TEXT) break;
      const amount = parseVnMoney(text);
      if (amount !== null) runs.push({ start, end, amount });
    }
  });
  // "1500" inside "1500 k" is not a second amount.
  const outer = runs.filter(
    (run) =>
      !runs.some(
        (other) =>
          other !== run && other.start <= run.start && other.end >= run.end,
      ),
  );
  const [only] = outer.length === 1 ? outer : [];
  const wordsAfter =
    only === undefined
      ? []
      : keys.filter((_key, index) => index > only.end && !taken.has(index));
  const doubtful =
    only !== undefined &&
    (HALF.test(wordsAfter[0] ?? '') ||
      (wordsAfter.length > 0 &&
        NO_UNIT.test(words.slice(only.start, only.end + 1).join(' '))));
  for (const { start, end } of outer) {
    range(start, end - start + 1).forEach((position) => taken.add(position));
  }
  return doubtful ? null : (only?.amount ?? null);
}

export interface RuleItem {
  /** The item of `splitQuickInput` that was read. */
  text: string;
  /**
   * The words that a merchant rule must equal to match this item, in the form a
   * rule keeps them, however long; `merchant` is null when they are too long to
   * be a title. Null when the item has no such words.
   */
  pattern: string | null;
  parsed: ParsedTx;
}

function parseItem(text: string, context: RuleContext): RuleItem {
  const words = toWords(text);
  const keys = toKeys(words);
  // Each reader takes its words, so that no later one reads them again.
  const taken = new Set<number>();
  const foundWallets = readWallets(keys, context.wallets, taken);
  const splits = readSplits(keys, taken);
  const occurredAt = readDate(keys, context.today, taken);
  const readValue = readAmount(words, keys, taken);
  // With two splits, there is no telling what the amount stands for.
  const amount = splits.length > 1 ? null : readValue;

  const leftOver = words.filter((_word, index) => !taken.has(index)).join(' ');
  const leftOverKey = toRulePattern(leftOver);
  const rule = context.merchantRules.find(
    ({ pattern }) =>
      leftOverKey !== '' && toRulePattern(pattern) === leftOverKey,
  );
  const category =
    context.categories.find(({ id }) => id === rule?.categoryId) ?? null;
  const kind = category?.kind ?? 'expense';

  const isWallet = (id: string) =>
    context.wallets.some((wallet) => wallet.id === id);
  let walletId: string | null = null;
  if (foundWallets.length === 1) {
    walletId = foundWallets[0] ?? null;
  } else if (foundWallets.length === 0) {
    walletId =
      rule?.walletId != null && isWallet(rule.walletId)
        ? rule.walletId
        : (context.wallets[0]?.id ?? null);
  }

  const ruleTitle = rule?.title?.trim() ?? '';
  const typedMerchant =
    leftOver === '' || leftOver.length > MAX_MERCHANT ? null : leftOver;
  const merchant =
    ruleTitle !== '' && ruleTitle.length <= MAX_MERCHANT
      ? ruleTitle
      : typedMerchant;

  const [peopleCount] = splits.length === 1 ? splits : [];
  const splitAmount = peopleCount !== undefined && amount !== null;
  const item = applySplitRules({
    kind,
    // Only an expense can be split, so a shared income is left to the user.
    amount: splitAmount && kind === 'income' ? null : amount,
    merchant,
    categoryId: category?.id ?? null,
    walletId,
    occurredAt,
    split: null,
    confidence: 0,
    question:
      splitAmount && kind === 'expense'
        ? {
            text: `“chia ${peopleCount}” nghĩa là gì?`,
            options: [
              {
                label: 'Phần tôi',
                values: { split: { totalAmount: amount, peopleCount } },
              },
              { label: 'Cả bữa', values: { amount, split: null } },
            ],
          }
        : null,
  });

  const certain =
    item.amount !== null &&
    item.categoryId !== null &&
    item.walletId !== null &&
    item.question === null;
  return {
    text,
    pattern: leftOverKey === '' ? null : leftOverKey,
    parsed: certain ? { ...item, confidence: 1 } : item,
  };
}

/**
 * Like `parseWithRules`, with the text of each item and the words that a rule
 * for it has to keep.
 */
export function parseItemsWithRules(
  text: string,
  context: RuleContext,
): RuleItem[] {
  isoDateSchema.parse(context.today);
  return splitQuickInput(text).map((item) => parseItem(item, context));
}

/**
 * Reads a quick-add sentence without AI, one `ParsedTx` for each item of
 * `splitQuickInput`. An item is certain, with confidence 1, when its amount,
 * category, and wallet are known and it asks nothing. Otherwise its confidence
 * is 0. A field that cannot be read is null.
 */
export function parseWithRules(text: string, context: RuleContext): ParsedTx[] {
  return parseItemsWithRules(text, context).map(({ parsed }) => parsed);
}
