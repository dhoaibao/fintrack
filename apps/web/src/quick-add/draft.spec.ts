import {
  parseWithRules,
  confirmPendingItemInputSchema,
  pendingItemSchema,
  saveQuickAddInputSchema,
  type Category,
  type PendingListItem,
  type RuleContext,
} from '@fintrack/shared';
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import {
  chooseOption,
  confidenceBadge,
  confirmationFirst,
  draftFromPending,
  isLastQuestion,
  isReady,
  setAmount,
  setCategory,
  setDate,
  splitDrafts,
  summarize,
  toConfirmInput,
  toDraft,
  toPendingItem,
  toSaveItem,
  type DraftItem,
} from './draft.js';

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const coffee: Category = {
  id: id(11),
  parentId: null,
  name: 'Cà phê',
  kind: 'expense',
  icon: 'coffee',
  colorToken: 'amber',
};
const salary: Category = {
  ...coffee,
  id: id(12),
  name: 'Lương',
  kind: 'income',
};

const context: RuleContext = {
  today: '2026-11-28',
  wallets: [{ id: id(1), name: 'Tiền mặt' }],
  categories: [coffee, salary],
  merchantRules: [
    { pattern: 'cf', categoryId: coffee.id, walletId: null },
    { pattern: 'lẩu', categoryId: coffee.id, walletId: null },
  ],
};

function drafts(text: string): DraftItem[] {
  return parseWithRules(text, context).map((parsed, index) =>
    toDraft({ text, parsed }, index),
  );
}

function draft(text: string): DraftItem {
  return drafts(text)[0]!;
}

/** The item with the confidence that a provider might give. */
function withConfidence(item: DraftItem, confidence: number): DraftItem {
  return { ...item, parsed: { ...item.parsed, confidence } };
}

describe('confidenceBadge', () => {
  it.each<[number, string, string]>([
    [1, 'certain', 'Chắc chắn 100%'],
    [0.9, 'certain', 'Chắc chắn 90%'],
    [0.894, 'likely', 'Khá chắc 89%'],
    [0.7, 'likely', 'Khá chắc 70%'],
    [0.69, 'confirm', 'Cần bạn xác nhận'],
  ])('labels %s as %s', (confidence, tone, label) => {
    expect(
      confidenceBadge(withConfidence(draft('cf 35k'), confidence)),
    ).toEqual({ tone, label });
  });

  it('asks to confirm an incomplete item, whatever its confidence', () => {
    expect(confidenceBadge(draft('trà 5k'))?.tone).toBe('confirm');
    expect(confidenceBadge(setAmount(draft('cf 35k'), null))?.tone).toBe(
      'confirm',
    );
  });

  it('drops the label once the user has completed an uncertain item', () => {
    const item = setCategory(draft('trà 5k'), coffee);

    expect(isReady(item)).toBe(true);
    expect(confidenceBadge(item)).toBeNull();
  });
});

describe('chooseOption', () => {
  const hotpot = draft('lẩu 420k chia 4');

  it('fills the item with what the option sets', () => {
    expect(isReady(hotpot)).toBe(false);

    expect(toSaveItem(chooseOption(hotpot, 0))).toMatchObject({
      option: 0,
      amount: 105000n,
      split: { totalAmount: 420000n, peopleCount: 4 },
    });
    expect(toSaveItem(chooseOption(chooseOption(hotpot, 0), 1))).toMatchObject({
      option: 1,
      amount: 420000n,
      split: null,
    });
  });

  it('leaves out the split of an item that is an income', () => {
    const item = chooseOption(setCategory(hotpot, salary), 0);

    expect(toSaveItem(item)).toMatchObject({ kind: 'income', split: null });
  });
});

describe('setCategory', () => {
  it('takes the kind of the category, and an income drops the split', () => {
    const share = chooseOption(draft('lẩu 420k chia 4'), 0);

    const income = setCategory(share, salary);

    expect(toSaveItem(income)).toMatchObject({ kind: 'income', split: null });
    // The request that saves it passes the rules of the API.
    expect(() =>
      z.encode(saveQuickAddInputSchema, {
        learn: true,
        items: [toSaveItem(income)],
      }),
    ).not.toThrow();
  });

  it.each([0, 1])(
    'gives back the split of option %i after an income',
    (option) => {
      const chosen = chooseOption(draft('lẩu 420k chia 4'), option);
      const before = toSaveItem(setCategory(chosen, coffee));

      const after = setCategory(setCategory(chosen, salary), coffee);

      expect(toSaveItem(after)).toEqual(before);
    },
  );

  it('checks the share again when the item is an expense again', () => {
    const share = chooseOption(draft('lẩu 420k chia 4'), 0);
    const income = setAmount(
      setCategory(setCategory(share, coffee), salary),
      500000n,
    );
    expect(isReady(income)).toBe(true);

    expect(isReady(setCategory(income, coffee))).toBe(false);
  });
});

describe('amounts and dates', () => {
  it('does not accept a share above the total of its split', () => {
    const share = chooseOption(draft('lẩu 420k chia 4'), 0);

    expect(isReady(setAmount(share, 420000n))).toBe(true);
    expect(isReady(setAmount(share, 420001n))).toBe(false);
  });

  it('keeps its date when the field is cleared or holds no date', () => {
    const item = draft('cf 35k');

    for (const date of ['', '2026-02-30', '0000-01-01', '20261-01-01']) {
      expect(setDate(item, date).occurredAt).toBe('2026-11-28');
    }
    expect(setDate(item, '2026-11-01').occurredAt).toBe('2026-11-01');
  });
});

describe('the whole list', () => {
  const list = drafts('cf 35k, trà 5k, lẩu 420k chia 4');

  it('puts first what needed confirmation when parsed, and then stays', () => {
    const order = (items: DraftItem[]) =>
      confirmationFirst(items).map((item) => item.index);

    expect(order(list)).toEqual([1, 2, 0]);
    expect(
      order(
        list.map((item) =>
          item.index === 1 ? setCategory(item, coffee) : item,
        ),
      ),
    ).toEqual([1, 2, 0]);
  });

  it('adds up the ready expenses and counts the items that wait', () => {
    expect(summarize(list)).toEqual({ expense: 35000n, waiting: 2 });
    expect(summarize([setCategory(list[1]!, salary), list[0]!])).toEqual({
      expense: 35000n,
      waiting: 0,
    });
  });

  it('knows when one answer is all that is left', () => {
    expect(isLastQuestion(list[2]!, list)).toBe(false);
    const completed = [list[0]!, setCategory(list[1]!, coffee), list[2]!];

    expect(isLastQuestion(completed[2]!, completed)).toBe(true);
  });
});

describe('waiting items (ADR-031)', () => {
  const [ready, waiting] = drafts('cf 35k, lẩu 420k chia 4') as [
    DraftItem,
    DraftItem,
  ];
  const chosen = chooseOption(setCategory(waiting, coffee), 0);

  it('splits the ready items from the others', () => {
    const split = splitDrafts([ready, waiting]);

    expect(split.ready.map(({ index }) => index)).toEqual([0]);
    expect(split.unready.map(({ index }) => index)).toEqual([1]);
  });

  it('keeps an item as the user left it, with empty fields empty', () => {
    const item = toPendingItem(waiting);

    expect(item).toMatchObject({
      index: 1,
      option: null,
      amount: 420_000n,
      categoryId: coffee.id,
      walletId: id(1),
    });
    expect(
      pendingItemSchema.safeParse(z.encode(pendingItemSchema, item)).success,
    ).toBe(true);
    const empty = toPendingItem({ ...waiting, amount: null, walletId: null });
    expect(empty).toMatchObject({ amount: null, walletId: null });
  });

  it('gives back the same draft from the list item, and confirms it', () => {
    const item = toPendingItem(chosen);
    const listed: PendingListItem = {
      ...item,
      parseId: id(200),
      text: chosen.text,
      parsed: chosen.parsed,
      createdAt: '2026-11-28T03:00:00.000Z',
    };

    const back = draftFromPending(listed);

    expect(back).toMatchObject({
      index: 1,
      option: 0,
      amount: chosen.amount,
      categoryId: chosen.categoryId,
      split: chosen.split,
    });
    expect(isReady(back)).toBe(true);
    const input = toConfirmInput(back);
    expect('index' in input).toBe(false);
    expect(
      confirmPendingItemInputSchema.safeParse(
        z.encode(confirmPendingItemInputSchema, input),
      ).success,
    ).toBe(true);
  });

  it('puts the ready and waiting items in one save input', () => {
    const { ready: items, unready } = splitDrafts([ready, waiting]);
    const input = {
      learn: true,
      items: items.map(toSaveItem),
      pending: unready.map(toPendingItem),
    };

    expect(
      saveQuickAddInputSchema.safeParse(
        z.encode(saveQuickAddInputSchema, input),
      ).success,
    ).toBe(true);
  });
});
