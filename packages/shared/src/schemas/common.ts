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
