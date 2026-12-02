import { z } from 'zod';
import { MAX_VND_AMOUNT } from '../money.js';

export const idSchema = z.uuid();
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const isoDateSchema = z.iso.date();

// JSON has no bigint, so money travels as a canonical digit string. The
// patterns cap the length at that of MAX_VND_AMOUNT before BigInt sees it.
function vndCodec(pattern: RegExp, min: bigint) {
  return z.codec(
    z.string().regex(pattern),
    z.bigint().min(min).max(MAX_VND_AMOUNT),
    {
      decode: (text) => BigInt(text),
      encode: (amount) => amount.toString(),
    },
  );
}

/** A stored amount: always positive. */
export const vndAmountSchema = vndCodec(/^[1-9][0-9]{0,14}$/, 1n);
export const vndNonNegativeSchema = vndCodec(/^(0|[1-9][0-9]{0,14})$/, 0n);
/** Only for computed values such as a wallet balance. */
export const vndSignedSchema = vndCodec(
  /^(0|-?[1-9][0-9]{0,14})$/,
  -MAX_VND_AMOUNT,
);

/**
 * A spending total. A single entry is capped at `MAX_VND_AMOUNT`, but many
 * entries of one bucket add up to more: the ledger sum is a PostgreSQL
 * `numeric`, so a total travels as decimal digits, up to the longest one this
 * codec reads.
 */
const MAX_TOTAL = 10n ** 30n - 1n;
export const vndTotalSchema = z.codec(
  z.string().regex(/^(0|[1-9][0-9]{0,29})$/),
  z.bigint().min(0n).max(MAX_TOTAL),
  {
    decode: (text) => BigInt(text),
    encode: (amount) => amount.toString(),
  },
);
export type VndTotal = z.output<typeof vndTotalSchema>;

/** A balance or a sum of balances: as long as a total, and it may be negative. */
export const vndSignedTotalSchema = z.codec(
  z.string().regex(/^(0|-?[1-9][0-9]{0,29})$/),
  z.bigint().min(-MAX_TOTAL).max(MAX_TOTAL),
  {
    decode: (text) => BigInt(text),
    encode: (amount) => amount.toString(),
  },
);
