import { describe, expect, it } from 'vitest';
import {
  formatVnd,
  MAX_VND_AMOUNT,
  parseVnMoney,
  parseMoneyField,
  parseQuickMoney,
} from './money.js';

describe('parseVnMoney', () => {
  it.each<[string, bigint]>([
    ['35k', 35_000n],
    ['35 k', 35_000n],
    ['35K', 35_000n],
    [' 35k ', 35_000n],
    ['35kđ', 35_000n],
    ['35k ₫', 35_000n],
    ['35.000đ', 35_000n],
    ['35.000Đ', 35_000n],
    ['35.000 ₫', 35_000n],
    ['35000', 35_000n],
    ['1000', 1_000n],
    ['2tr5', 2_500_000n],
    ['2 tr 5', 2_500_000n],
    ['2TR5', 2_500_000n],
    ['2tr50', 2_500_000n],
    ['2tr05', 2_050_000n],
    ['1tr250', 1_250_000n],
    ['1,25tr', 1_250_000n],
    ['1tr2505', 1_250_500n],
    ['1,2tr', 1_200_000n],
    ['1.2tr', 1_200_000n],
    ['1.25tr', 1_250_000n],
    ['1 củ 2', 1_200_000n],
    ['0,5tr', 500_000n],
    ['3 củ', 3_000_000n],
    ['3củ', 3_000_000n],
    ['3 CỦ', 3_000_000n],
    ['1 lít', 100_000n],
    ['1 xị', 100_000n],
    ['1 LÍT', 100_000n],
    ['2 xị', 200_000n],
    ['1 lít 2', 120_000n],
    ['1,2 lít', 120_000n],
    ['35k5', 35_500n],
    ['35,5k', 35_500n],
    ['1,5k', 1_500n],
    ['150.000', 150_000n],
    ['1.250.000', 1_250_000n],
    ['999.999.999.999.999', MAX_VND_AMOUNT],
    ['999999999tr', 999_999_999_000_000n],
  ])('reads %j', (text, expected) => {
    expect(parseVnMoney(text)).toBe(expected);
  });

  it.each(['3 củ', '1 lít', '1 xị'])(
    'reads decomposed Unicode input %j',
    (text) => {
      const decomposed = text.normalize('NFD');

      expect(decomposed).not.toBe(text);
      expect(parseVnMoney(decomposed)).toBe(parseVnMoney(text));
      expect(parseVnMoney(decomposed)).not.toBeNull();
    },
  );

  it.each([
    // Below 1000, zero, or signed.
    '35',
    '999',
    '35đ',
    '0',
    '0k',
    '0,0tr',
    '-35k',
    '−35k',
    '+35k',
    // Missing or doubled parts.
    '35kk',
    'k',
    'tr',
    'đ',
    '',
    '   ',
    // Units that are not accepted.
    '35 nghìn',
    '35 ngàn',
    '1 triệu',
    '1 tỷ',
    '3 cu',
    '1 lit',
    '1 xi',
    // Decimals without a unit and bad grouping.
    '1,2',
    '1.2',
    '1.25.000',
    '35.000,5',
    '1 250 000',
    '150,000',
    '1,250,000',
    // Mixed forms and too many digits for the unit.
    '1,2tr5',
    '2tr5k',
    '2tr5000000',
    '35k5000',
    '1,2345k',
    '1,2345678tr',
    // A dot before three digits is ambiguous.
    '1.250tr',
    '1.500k',
    // Above the upper bound.
    '1000000000tr',
    '1.000.000.000.000.000',
    '1000000000000000',
    // Anything besides the amount.
    '035000',
    '035k',
    '35k momo',
    '₫35.000',
    '35 vnd',
    '1e6',
    '35000 35000 35000 35000 35000 35000',
  ])('returns null for %j', (text) => {
    expect(parseVnMoney(text)).toBeNull();
  });
});

describe('formatVnd', () => {
  it.each<[bigint, string]>([
    [35_000n, '35.000'],
    [1_250_000n, '1.250.000'],
    [28_000_000n, '28.000.000'],
    [999n, '999'],
    [1_000n, '1.000'],
    [0n, '0'],
    [-105_000n, '\u2212105.000'],
    [-999n, '\u2212999'],
    [MAX_VND_AMOUNT, '999.999.999.999.999'],
  ])('formats %s', (amount, expected) => {
    expect(formatVnd(amount)).toBe(expected);
  });

  it('uses the true minus sign, not a hyphen', () => {
    expect(formatVnd(-1n)).not.toContain('-');
    expect(formatVnd(-1n).codePointAt(0)).toBe(0x2212);
  });
});

describe('parseQuickMoney (ADR-091)', () => {
  it.each([
    ['2.5m', 2_500_000n],
    ['2,5m', 2_500_000n],
    ['2,25m', 2_250_000n],
    // The Vietnamese unit keeps its three decimals (ADR-093).
    ['1,500tr', 1_500_000n],
    ['1,125k', 1_125n],
    ['2m', 2_000_000n],
    ['2M', 2_000_000n],
    ['0,5m', 500_000n],
    ['2mil', 2_000_000n],
    ['2 mil', 2_000_000n],
    ['2.5 million', 2_500_000n],
    ['25 million', 25_000_000n],
    ['150,000', 150_000n],
    ['1,500,000', 1_500_000n],
    ['150,000đ', 150_000n],
  ])('reads the English %s', (text, amount) => {
    expect(parseQuickMoney(text)).toBe(amount);
  });

  it.each(['35k', '2tr5', '2,5tr', '3 củ', '150.000', '1.500.000đ', '35000'])(
    'reads %s as a form does',
    (text) => {
      expect(parseVnMoney(text)).not.toBeNull();
      expect(parseQuickMoney(text)).toBe(parseVnMoney(text));
    },
  );

  it.each([
    '1500 M',
    '2 m',
    '5m2',
    '2m5',
    '2.500m',
    // A comma before three digits could group thousands too (ADR-093).
    '1,500m',
    '2,000 million',
    '1,250 mil',
    '0,125m',
    '1,5',
    '1,50',
    '1,50,000',
    '150,00',
    '0m',
    '1000000000m',
    'million',
    '2 millions',
  ])('does not read %s', (text) => {
    expect(parseQuickMoney(text)).toBeNull();
  });
});

describe('parseMoneyField (ADR-094)', () => {
  it.each<[string, bigint]>([
    ['1', 1n],
    ['20', 20n],
    ['999', 999n],
    ['20đ', 20n],
    ['20 ₫', 20n],
    ['35k', 35_000n],
    ['1000', 1_000n],
    ['2.5m', 2_500_000n],
  ])('reads %s', (text, amount) => {
    expect(parseMoneyField(text)).toBe(amount);
  });

  it.each(['0', '007', '-5', '1,5', '1.5', '2 m', '2.500m', 'abc', ''])(
    'reads no amount in "%s"',
    (text) => {
      expect(parseMoneyField(text)).toBeNull();
    },
  );

  it('leaves a bare number below 1000 unread in a sentence', () => {
    expect(parseQuickMoney('20')).toBeNull();
  });
});
