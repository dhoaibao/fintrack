/**
 * Stands in for an AI provider in the tests of quick add: it reads an item
 * written as "words 35k", with an optional "chia N", and knows the category of
 * the words that a test names.
 */
import {
  providerParsedTxSchema,
  splitQuickInput,
  type ParsedTx,
} from '@fintrack/shared';

const AMOUNT = /(?:^|\s)(\d+)k(?=\s|$)/u;
const SPLIT = /(?:^|\s)(chia (\d+))(?=\s|$)/u;

export interface ReaderContext {
  today: string;
  /** The first is the default. */
  wallets: readonly { id: string; name: string }[];
  /** The category that the reader gives each of these words. */
  categories?: Readonly<Record<string, string>>;
}

function readItem(
  text: string,
  { today, wallets, categories = {} }: ReaderContext,
): ParsedTx {
  const amount = AMOUNT.exec(text);
  const split = SPLIT.exec(text);
  let words = text
    .replace(amount?.[0] ?? '', ' ')
    .replace(split?.[0] ?? '', ' ');
  const wallet = wallets.find(({ name }) =>
    words.toLowerCase().includes(name.toLowerCase()),
  );
  if (wallet) words = words.replace(new RegExp(wallet.name, 'iu'), ' ');
  const merchant = words.split(/\s+/u).filter(Boolean).join(' ');
  const total = amount ? `${amount[1]}000` : null;
  const categoryId = categories[merchant] ?? null;
  const walletId = wallet?.id ?? wallets[0]?.id ?? null;
  const asks = split !== null && total !== null;
  const certain = total && categoryId && walletId && !asks;

  return providerParsedTxSchema.parse({
    kind: 'expense',
    amount: total,
    merchant: merchant === '' ? null : merchant,
    categoryId,
    walletId,
    occurredAt: today,
    split: null,
    confidence: certain ? 1 : 0,
    question: asks
      ? {
          text: `“${split[1]}” nghĩa là gì?`,
          options: [
            {
              label: 'Phần tôi',
              values: {
                split: { totalAmount: total, peopleCount: Number(split[2]) },
              },
            },
            { label: 'Cả bữa', values: { amount: total, split: null } },
          ],
        }
      : null,
  });
}

/** The items of a sentence, as the parse of the API gives them. */
export function readSentence(
  text: string,
  context: ReaderContext,
): { text: string; parsed: ParsedTx }[] {
  return splitQuickInput(text).map((item) => ({
    text: item,
    parsed: readItem(item, context),
  }));
}
