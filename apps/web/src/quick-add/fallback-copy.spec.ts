import type { AiCallOutcome, QuickAddAttempt } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import { describeFallback } from './fallback-copy.js';

const attempt = (
  name: string,
  outcome: AiCallOutcome = 'timeout',
  httpStatus: number | null = null,
): QuickAddAttempt => ({
  id: 'abcdef00-0000-4000-8000-000000000001',
  name,
  outcome,
  httpStatus,
});

describe('describeFallback', () => {
  it.each<[AiCallOutcome, number | null, string]>([
    ['timeout', null, 'Claude không phản hồi'],
    ['http_error', 401, 'Claude trả về lỗi 401'],
    ['http_error', null, 'Claude: Lỗi'],
    ['refused_address', null, 'Claude: Địa chỉ bị chặn'],
    ['schema_mismatch', 200, 'Claude: Sai định dạng'],
    ['network_error', null, 'Claude: Không kết nối được'],
    ['key_unreadable', null, 'Claude: Cần nhập lại key'],
  ])('says %s %s in the title', (outcome, httpStatus, title) => {
    expect(
      describeFallback([attempt('Claude', outcome, httpStatus)]).title,
    ).toBe(title);
  });

  it.each<[string[], string]>([
    [[], 'Đã dùng bộ quy tắc có sẵn.'],
    [['Gemini Flash'], 'Đã thử Gemini Flash rồi dùng bộ quy tắc có sẵn.'],
    [['B', 'C'], 'Đã thử B và C rồi dùng bộ quy tắc có sẵn.'],
    [['B', 'C', 'D', 'E'], 'Đã thử B, C, D và E rồi dùng bộ quy tắc có sẵn.'],
  ])('names the others that were tried: %j', (others, used) => {
    const { title, text } = describeFallback([
      attempt('Claude'),
      ...others.map((name) => attempt(name, 'http_error', 500)),
    ]);

    expect(title).toBe('Claude không phản hồi');
    expect(text).toBe(`${used} Kết quả có thể kém chính xác hơn.`);
  });
});
