import type { Goal } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import {
  fundHeading,
  fundPhoneHeading,
  fundProjection,
  monthText,
  shortMoney,
  subtitle,
  suggestionOf,
  tenthsText,
  transferLine,
} from './copy.js';
import { fund, sinking } from './test-data.js';

describe('the words of S05', () => {
  it.each([
    [15_000_000n, '15 tr'],
    [1_500_000n, '1,5 tr'],
    [2_050_000n, '2,05 tr'],
    [1_200_000_000n, '1.200 tr'],
    // Not exact in millions with two decimals, so the figure stays whole.
    [15_000_001n, '15.000.001 ₫'],
    [999_999n, '999.999 ₫'],
  ])('writes %s short', (amount, words) => {
    expect(shortMoney(amount)).toBe(words);
  });

  it('writes a month and tenths', () => {
    expect(monthText('2027-01')).toBe('01/2027');
    expect(tenthsText(36)).toBe('3,6');
    expect(tenthsText(60)).toBe('6');
    expect(tenthsText(0)).toBe('0');
    expect(tenthsText(12_000)).toBe('1.200');
  });

  it('says on which day the goals take their auto-contribution', () => {
    const on = (day: number, enabled = true): Goal =>
      sinking(1, {
        auto: { ...sinking(1).auto!, day, enabled },
      });
    expect(subtitle([on(5), on(5)])).toBe(
      'Quỹ khẩn cấp luôn ở đầu. Các mục tiêu khác tự góp vào ngày 5 hằng tháng.',
    );
    expect(subtitle([on(5), on(10)])).toBe(
      'Quỹ khẩn cấp luôn ở đầu. Các mục tiêu khác tự góp vào ngày đã chọn mỗi tháng.',
    );
    expect(subtitle([on(5, false), sinking(2, { auto: null })])).toBe(
      'Quỹ khẩn cấp luôn ở đầu.',
    );
  });

  it('heads the fund with its runway, and projects when it fills', () => {
    expect(fundHeading(fund())).toBe('Quỹ khẩn cấp · đủ sống 3,6 tháng');
    expect(fundPhoneHeading(fund())).toBe('Quỹ khẩn cấp · 3,6 / 6 tháng');
    expect(fundHeading(fund({ runwayTenths: null }))).toBe('Quỹ khẩn cấp');
    expect(fundProjection(fund())).toBe('Đủ 6 tháng vào 06/2027');
    expect(fundProjection(fund({ saved: 87_000_000n }))).toBe('Đã đủ 6 tháng');
    expect(fundProjection(fund({ projectedMonth: null }))).toBeNull();
    expect(fundProjection(fund({ target: null }))).toBeNull();
  });

  it('names a transfer, its other wallet, and its day', () => {
    expect(transferLine('auto', 'Vietcombank', '2026-11-05')).toBe(
      'Tự góp · từ Vietcombank · 05/11',
    );
    expect(transferLine('withdraw', 'MoMo', '2026-11-12')).toBe(
      'Rút ra · về MoMo · 12/11',
    );
    expect(transferLine('manual', undefined, '2026-11-12')).toBe(
      'Góp tay · 12/11',
    );
  });

  it('suggests for the goal behind with the nearest deadline', () => {
    const later = sinking(2, { name: 'Laptop', deadline: '2027-09' });
    const nearest = sinking(1);

    expect(
      suggestionOf(
        [later, nearest, sinking(3, { status: 'on_track' })],
        '2026-11-20',
      ),
    ).toMatchObject({
      goal: { id: nearest.id },
      title: 'Tết 2027 đang chậm 3 tháng',
      text: 'Còn thiếu 6.500.000 ₫ trong 2 tháng. Tăng tự góp từ 1.500.000 lên 3.250.000 ₫?',
    });
    expect(
      suggestionOf(
        [sinking(1, { auto: null, monthsLate: null })],
        '2027-01-02',
      ),
    ).toMatchObject({
      title: 'Tết 2027 cần góp thêm',
      text: 'Còn thiếu 6.500.000 ₫, hạn 01/2027. Cần góp 3.250.000 ₫ mỗi tháng để kịp hạn.',
    });
    expect(
      suggestionOf([sinking(1, { status: 'reached' })], '2026-11-20'),
    ).toBeNull();
  });
});
