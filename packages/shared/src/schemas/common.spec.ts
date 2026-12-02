import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MAX_VND_AMOUNT } from '../money.js';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
  vndSignedSchema,
  vndSignedTotalSchema,
  vndTotalSchema,
} from './common.js';

const MAX_TEXT = MAX_VND_AMOUNT.toString();

describe.each([
  ['vndAmountSchema', vndAmountSchema, ['1', '35000', MAX_TEXT]],
  ['vndNonNegativeSchema', vndNonNegativeSchema, ['0', '35000', MAX_TEXT]],
  [
    'vndSignedSchema',
    vndSignedSchema,
    ['0', '-105000', '35000', MAX_TEXT, `-${MAX_TEXT}`],
  ],
])('%s', (_name, schema, accepted) => {
  it.each(accepted)('round-trips %j', (text) => {
    const amount = schema.parse(text);

    expect(amount).toBe(BigInt(text));
    expect(z.encode(schema, amount)).toBe(text);
  });

  it.each<unknown>([
    35000,
    35000n,
    null,
    undefined,
    '',
    ' 1',
    '1 ',
    '01',
    '00',
    '-0',
    '+1',
    '1.5',
    '1,5',
    '35.000',
    '1e3',
    '0x10',
    'abc',
    '1000000000000000',
    '-1000000000000000',
  ])('rejects the wire value %o', (value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it.each([MAX_VND_AMOUNT + 1n, -MAX_VND_AMOUNT - 1n])(
    'refuses to encode the out-of-range amount %s',
    (amount) => {
      expect(schema.safeEncode(amount).success).toBe(false);
    },
  );
});

describe('totals past the cap of one entry', () => {
  const longest = '9'.repeat(30);

  it.each([
    ['vndTotalSchema', vndTotalSchema, ['0', `${MAX_TEXT}0`, longest]],
    [
      'vndSignedTotalSchema',
      vndSignedTotalSchema,
      ['0', '-105000', `${MAX_TEXT}0`, `-${longest}`],
    ],
  ])('%s round-trips its wire values', (_name, schema, accepted) => {
    for (const text of accepted) {
      expect(z.encode(schema, schema.parse(text))).toBe(text);
    }
  });

  it('refuses a 31st digit and, unsigned, a negative', () => {
    expect(vndTotalSchema.safeParse(`${longest}0`).success).toBe(false);
    expect(vndTotalSchema.safeParse('-1').success).toBe(false);
    expect(vndSignedTotalSchema.safeParse(`-${longest}0`).success).toBe(false);
  });
});

describe('lower bounds', () => {
  it.each(['0', '-1'])('vndAmountSchema rejects %j', (text) => {
    expect(vndAmountSchema.safeParse(text).success).toBe(false);
  });

  it('vndNonNegativeSchema rejects a negative amount', () => {
    expect(vndNonNegativeSchema.safeParse('-1').success).toBe(false);
  });

  it('refuses to encode an amount below the bound', () => {
    expect(vndAmountSchema.safeEncode(0n).success).toBe(false);
    expect(vndNonNegativeSchema.safeEncode(-1n).success).toBe(false);
  });
});

describe('ids and dates', () => {
  it('accepts only uuids as ids', () => {
    expect(
      idSchema.safeParse('3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f').success,
    ).toBe(true);
    expect(idSchema.safeParse('42').success).toBe(false);
  });

  it.each(['2026-11-26T15:00:00+07:00', '2026-11-26T08:00:00.000Z'])(
    'accepts the timestamp %j',
    (text) => {
      expect(isoDateTimeSchema.parse(text)).toBe(text);
    },
  );

  it.each(['2026-11-26T15:00:00', '2026-11-26', '26/11/2026 15:00'])(
    'rejects the timestamp %j',
    (text) => {
      expect(isoDateTimeSchema.safeParse(text).success).toBe(false);
    },
  );

  it('accepts a calendar date and rejects other forms', () => {
    expect(isoDateSchema.safeParse('2026-11-26').success).toBe(true);
    expect(isoDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(isoDateSchema.safeParse('26/11/2026').success).toBe(false);
  });
});
