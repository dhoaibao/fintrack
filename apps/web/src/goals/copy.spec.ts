import type { Goal } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import {
  GOALS_COPY,
  behindText,
  fundCardHeading,
  goalTransfer,
  listTransfer,
  offerText,
  fundHeading,
  fundProjection,
  monthText,
  shortMoney,
  subtitle,
  suggestionOf,
  tenthsText,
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
    expect(fundCardHeading(fund())).toBe(
      'Quỹ khẩn cấp · đủ sống 3,6 / 6 tháng',
    );
    expect(fundCardHeading(fund({ runwayTenths: null }))).toBe('Quỹ khẩn cấp');
    expect(fundHeading(fund({ runwayTenths: null }))).toBe('Quỹ khẩn cấp');
    expect(fundProjection(fund())).toBe('Đủ 6 tháng vào 06/2027');
    expect(fundProjection(fund({ saved: 87_000_000n }))).toBe('Đã đủ 6 tháng');
    expect(fundProjection(fund({ projectedMonth: null }))).toBeNull();
    expect(fundProjection(fund({ target: null }))).toBeNull();
  });

  it('names a transfer on the list and on its goal', () => {
    expect(
      listTransfer({ kind: 'auto' }, 'Tết 2027', 'Vietcombank', '2026-11-05'),
    ).toEqual({
      title: 'Góp vào Tết 2027',
      line: 'Tự góp · từ Vietcombank · 05/11',
    });
    expect(
      listTransfer({ kind: 'withdraw' }, 'Tết 2027', 'MoMo', '2026-11-12'),
    ).toEqual({ title: 'Rút từ Tết 2027', line: 'về MoMo · 12/11' });
    expect(goalTransfer({ kind: 'auto' }, 'MoMo', '2026-09-05')).toEqual({
      title: 'Tự góp tháng 9',
      line: 'từ MoMo · 05/09',
    });
    expect(goalTransfer({ kind: 'manual' }, undefined, '2026-11-12')).toEqual({
      title: 'Góp tay',
      line: '12/11',
    });
  });

  it('offers a fund with its target, or says why there is none', () => {
    expect(offerText(10_000_000n, false)).toBe(
      'FinTrack gợi ý 6 tháng chi tiêu trung bình. Với mức chi 10.000.000 ₫/tháng của bạn là 60.000.000 ₫.',
    );
    expect(offerText(10_000_000n, true)).toBe(
      'Nên bắt đầu với quỹ khẩn cấp: 6 tháng chi tiêu, khoảng 60.000.000 ₫.',
    );
    expect(offerText(null, true)).toBe(
      'Nên bắt đầu với quỹ khẩn cấp: 6 tháng chi tiêu. Cần ít nhất một tháng chi tiêu trọn vẹn để tính số tháng.',
    );
  });

  it('counts full months of spending in both languages', () => {
    expect(GOALS_COPY.vi.noBasis).toContain('một tháng chi tiêu trọn vẹn');
    expect(GOALS_COPY.en.noBasis).toContain('one full month of spending');
  });

  it('says how a goal behind can be on time again', () => {
    expect(behindText(sinking(1), '2026-11-20')).toBe(
      'Đang tự góp 1.500.000 ₫/tháng. Tăng lên 3.250.000 ₫/tháng hoặc lùi hạn sang 04/2027.',
    );
    expect(behindText(sinking(1, { projectedMonth: null }), '2026-11-20')).toBe(
      'Đang tự góp 1.500.000 ₫/tháng. Tăng lên 3.250.000 ₫/tháng.',
    );
    expect(behindText(sinking(1, { auto: null }), '2026-11-20')).toBe(
      'Chưa bật tự góp. Cần góp 3.250.000 ₫/tháng để kịp hạn.',
    );
    expect(behindText(sinking(1), '2027-01-02')).toBe(
      'Còn thiếu 6.500.000 ₫, hạn 01/2027.',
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
      text: 'Đang tự góp 1.500.000 ₫/tháng, cần 3.250.000 ₫/tháng để đủ 15.000.000 ₫ vào 01/2027.',
    });
    expect(
      suggestionOf(
        [sinking(1, { auto: null, monthsLate: null })],
        '2027-01-02',
      ),
    ).toMatchObject({
      title: 'Tết 2027 cần góp thêm',
      text: 'Còn thiếu 6.500.000 ₫, hạn 01/2027.',
    });
    expect(
      suggestionOf([sinking(1, { status: 'reached' })], '2026-11-20'),
    ).toBeNull();
  });
});
