import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATEGORY_NAMES,
  isDefaultCategoryName,
  SYSTEM_NAMES,
} from './default-names.js';
import { presetBuckets } from './schemas/budget.js';
import { ADJUSTMENT_TITLE, ADJUSTMENT_TITLES } from './schemas/transaction.js';

const EMOJI = /\p{Extended_Pictographic}/u;

describe('the names the system writes (ADR-090)', () => {
  it('has both languages for every name, with no emoji', () => {
    for (const names of [
      ...Object.values(DEFAULT_CATEGORY_NAMES),
      ...Object.values(SYSTEM_NAMES),
      ADJUSTMENT_TITLES,
    ]) {
      expect(names.vi.trim()).toBe(names.vi);
      expect(names.en.trim()).toBe(names.en);
      expect(names.en).not.toBe('');
      expect(EMOJI.test(`${names.vi}${names.en}`)).toBe(false);
    }
  });

  it('keeps the Vietnamese names as they were', () => {
    expect(Object.values(DEFAULT_CATEGORY_NAMES).map(({ vi }) => vi)).toEqual([
      'Ăn uống',
      'Cà phê',
      'Di chuyển',
      'Hóa đơn',
      'Mua sắm',
      'Giải trí',
      'Sức khỏe',
      'Học tập',
      'Khác',
      'Lương',
      'Thưởng',
      'Thu nhập khác',
    ]);
    expect(Object.values(SYSTEM_NAMES).map(({ vi }) => vi)).toEqual([
      'Cá nhân',
      'Tiền mặt',
      'Quỹ khẩn cấp',
      'Chuyển sang Tiết kiệm',
      'Phí trả góp',
    ]);
    expect(ADJUSTMENT_TITLES.vi).toBe(ADJUSTMENT_TITLE);
    expect(ADJUSTMENT_TITLES.en).toBe('Balance adjustment');
  });

  it('finds a default category by either name and no other', () => {
    expect(isDefaultCategoryName('Lương', 'salary')).toBe(true);
    expect(isDefaultCategoryName('Salary', 'salary')).toBe(true);
    expect(isDefaultCategoryName('salary', 'salary')).toBe(false);
    expect(isDefaultCategoryName('Lương', 'bonus')).toBe(false);
  });

  it('names the preset jars in the language asked for', () => {
    expect(presetBuckets('jars').map(({ name }) => name)).toEqual([
      'Thiết yếu',
      'Tiết kiệm',
      'Giáo dục',
      'Hưởng thụ',
      'Tự do tài chính',
      'Cho đi',
    ]);
    expect(presetBuckets('jars', 'en').map(({ name }) => name)).toEqual([
      'Essentials',
      'Savings',
      'Education',
      'Enjoyment',
      'Financial freedom',
      'Giving',
    ]);
    expect(
      presetBuckets('fifty_thirty_twenty', 'en').map(({ name }) => name),
    ).toEqual(['Needs', 'Wants', 'Savings and debt repayment']);
    expect(presetBuckets('envelopes', 'en')).toEqual([]);
    expect(presetBuckets('zero_based')).toEqual([]);
  });
});
