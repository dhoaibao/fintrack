import { randomUUID } from 'node:crypto';
import {
  providerParsedTxSchema,
  type ParsedTx,
  type ParsedTxWire,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { vi } from 'vitest';
import { AiProviderService } from '../../../src/ai/ai-provider.service.js';
import type { ParseContext } from '../../../src/ai/llm-adapter.js';

const AMOUNT = /(?:^|\s)(\d+)k(?=\s|$)/u;
const SPLIT = /(?:^|\s)((?:chia|split) (\d+))(?=\s|$)/u;

/**
 * What a provider would answer for one item written as "words 35k", with an
 * optional "chia N". It names a wallet only when the words do, and no category.
 */
function readItem(
  text: string,
  { wallets, today }: Omit<ParseContext, 'examples'>,
  given: Partial<ParsedTxWire>,
): ParsedTx {
  const amount = AMOUNT.exec(text);
  const split = SPLIT.exec(text);
  let words = text
    .replace(amount?.[0] ?? '', ' ')
    .replace(split?.[0] ?? '', ' ');
  const wallet = wallets.find(({ name }) =>
    words.toLowerCase().includes(name.toLowerCase()),
  );
  if (wallet) {
    words = words.replace(new RegExp(wallet.name, 'iu'), ' ');
  }
  const merchant = words.split(/\s+/u).filter(Boolean).join(' ');
  const total = amount ? `${amount[1]}000` : null;

  return providerParsedTxSchema.parse({
    kind: 'expense',
    amount: total,
    merchant: merchant === '' || merchant.length > 100 ? null : merchant,
    categoryId: null,
    walletId: wallet?.id ?? null,
    occurredAt: today,
    split: null,
    confidence: 0.5,
    question:
      split && total
        ? {
            text: `“${split[1]}” nghĩa là gì?`,
            options: [
              {
                label: 'Phần tôi',
                values: {
                  split: {
                    totalAmount: total,
                    peopleCount: Number(split[2]),
                  },
                },
              },
              { label: 'Cả bữa', values: { amount: total, split: null } },
            ],
          }
        : null,
    ...given,
  });
}

/**
 * Stands in for the providers of every workspace of `app`, until the mocks are
 * restored. `given` replaces fields of every item it reads.
 */
export function fakeModel(
  app: INestApplication,
  given: Partial<ParsedTxWire> = {},
) {
  const profile = { id: randomUUID(), name: 'Fake model', timeoutMs: 1000 };
  return vi
    .spyOn(app.get(AiProviderService), 'parseWithChain')
    .mockImplementation((_workspaceId, context) =>
      Promise.resolve({
        success: {
          profile,
          items: context.items.map((text) => readItem(text, context, given)),
        },
        firstFailed: false,
        tried: [{ profile, outcome: 'success', httpStatus: 200 }],
      }),
    );
}
