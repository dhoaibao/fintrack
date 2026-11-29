import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiCallOutcome, AiLastCall } from '@fintrack/shared';
import { fetchAiProviders } from '../lib/api.js';
import {
  describeFailure,
  describeSample,
  describeStatus,
  failureTitle,
  formatSeconds,
  needsNewKey,
} from './copy.js';

const call = (
  outcome: AiCallOutcome,
  httpStatus: number | null = null,
  latencyMs = 1200,
): AiLastCall => ({ outcome, httpStatus, latencyMs });

afterEach(() => vi.unstubAllGlobals());

describe('the status of the last call', () => {
  it.each<[AiLastCall | null, string, string]>([
    [null, 'Chưa kiểm tra', 'neutral'],
    [call('success'), 'Hoạt động · 1,2 giây', 'success'],
    [call('success', 200, 0), 'Hoạt động · 0 giây', 'success'],
    [call('success', 200, 640), 'Hoạt động · 0,6 giây', 'success'],
    [call('success', 200, 3000), 'Hoạt động · 3 giây', 'success'],
    [call('success', 200, 9e15), 'Hoạt động · 999 giây', 'success'],
    [call('http_error', 401), 'Lỗi 401', 'danger'],
    [call('http_error'), 'Lỗi', 'danger'],
    [call('http_error', -1), 'Lỗi -1', 'danger'],
    [call('timeout'), 'Quá thời gian', 'danger'],
    [call('refused_address'), 'Địa chỉ bị chặn', 'danger'],
    [call('schema_mismatch', 200), 'Sai định dạng', 'danger'],
    [call('network_error'), 'Không kết nối được', 'danger'],
    [call('key_unreadable'), 'Cần nhập lại key', 'danger'],
  ])('reads %j as %s', (lastCall, label, tone) => {
    expect(describeStatus(lastCall)).toMatchObject({ label, tone });
  });

  it('is short on a phone for a call that worked', () => {
    expect(describeStatus(call('success')).compactLabel).toBe(
      'Hoạt động · 1,2s',
    );
    expect(describeStatus(call('success')).shortLabel).toBe('1,2s');
    expect(describeStatus(call('http_error', 401)).shortLabel).toBe('Lỗi 401');
  });

  it.each<[AiLastCall, string]>([
    [call('http_error', 401), 'API key không hợp lệ, hết hạn hoặc bị thu hồi.'],
    [call('http_error', 403), 'API key không hợp lệ, hết hạn hoặc bị thu hồi.'],
    [
      call('http_error', 404),
      'Không tìm thấy địa chỉ hoặc model. Kiểm tra Base URL và model.',
    ],
    [
      call('http_error', 429),
      'Nhà cung cấp đang giới hạn lượt gọi. Thử lại sau.',
    ],
    [call('http_error', 500), 'Máy chủ nhà cung cấp đang lỗi. Thử lại sau.'],
    [call('http_error', 599), 'Máy chủ nhà cung cấp đang lỗi. Thử lại sau.'],
    [call('http_error', 302), 'Nhà cung cấp từ chối yêu cầu.'],
    [call('http_error', 600), 'Nhà cung cấp từ chối yêu cầu.'],
    [call('http_error'), 'Nhà cung cấp từ chối yêu cầu.'],
    [call('timeout'), 'Không trả lời trong 15 giây.'],
    [call('refused_address'), 'Base URL trỏ tới địa chỉ không được phép gọi.'],
    [call('schema_mismatch'), 'Trả lời không đúng mẫu JSON. Thử model khác.'],
    [
      call('network_error'),
      'Không kết nối được tới máy chủ. Kiểm tra Base URL.',
    ],
    [
      call('key_unreadable'),
      'Máy chủ không đọc được key đã lưu. Nhập lại API key.',
    ],
  ])('explains %j', (lastCall, expected) => {
    expect(describeFailure(lastCall, 15_000)).toBe(expected);
  });

  it('has nothing to explain for a call that worked', () => {
    expect(describeFailure(call('success'), 15_000)).toBeNull();
  });

  it('asks for a new key only where one can help', () => {
    expect(needsNewKey(call('http_error', 401))).toBe(true);
    expect(needsNewKey(call('http_error', 403))).toBe(true);
    expect(needsNewKey(call('key_unreadable'))).toBe(true);
    expect(needsNewKey(call('http_error', 429))).toBe(false);
    expect(needsNewKey(call('network_error'))).toBe(false);
  });

  it('names the provider in the title of a notice', () => {
    const provider = { name: 'OpenRouter' } as Parameters<
      typeof failureTitle
    >[0];

    expect(
      failureTitle({ ...provider, lastCall: call('http_error', 401) }),
    ).toBe('OpenRouter trả về lỗi 401');
    expect(failureTitle({ ...provider, lastCall: call('timeout') })).toBe(
      'OpenRouter: Quá thời gian',
    );
  });

  it('rounds seconds to one digit and never shows less than none', () => {
    expect(formatSeconds(1249)).toBe('1,2');
    expect(formatSeconds(-5)).toBe('0');
    expect(formatSeconds(Number.MAX_SAFE_INTEGER)).toBe('999');
  });
});

describe('what the sample gave', () => {
  const result = {
    kind: 'expense' as const,
    amount: 35_000n,
    merchant: 'cf',
    categoryId: 'c1',
    walletId: 'w1',
    occurredAt: '2026-11-29',
    split: null,
    confidence: 0.9,
    question: null,
  };
  const categories = [{ id: 'c1', name: 'Cà phê' }];
  const wallets = [{ id: 'w1', name: 'MoMo' }];
  const format = (amount: bigint) => `${amount}`;

  it('names the category, the amount, and the wallet', () => {
    expect(describeSample(result, categories, wallets, format)).toBe(
      'Thử với “cf 35k momo” → trả đúng mẫu JSON: Cà phê, 35000 ₫, MoMo.',
    );
  });

  it('says what was not read, also for ids that are not in the lists', () => {
    expect(
      describeSample(
        { ...result, amount: null, categoryId: 'gone', walletId: null },
        categories,
        wallets,
        format,
      ),
    ).toBe(
      'Thử với “cf 35k momo” → trả đúng mẫu JSON: Chưa rõ, Chưa rõ, Chưa rõ.',
    );
  });
});

describe('the list from the server', () => {
  const row = {
    id: '0b5f7c0e-8f55-4a53-9a6c-3f0f4a4b1c11',
    protocol: 'openai',
    name: 'P',
    baseUrl: 'https://api.openai.com/v1',
    model: 'm',
    keyLast4: '31c0',
    temperature: 0.2,
    timeoutMs: 15_000,
    priority: 1,
    enabled: true,
    lastCall: null,
  };
  const answer = (providers: unknown[]) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ providers }))),
    );

  it('drops every field that a profile does not have', async () => {
    answer([{ ...row, apiKey: 'sk-secret-0123456789', apiKeyEnc: 'sealed' }]);

    expect(await fetchAiProviders('w')).toEqual([row]);
  });

  it.each([
    ['an unknown outcome', { outcome: 'boom', httpStatus: 1, latencyMs: 1 }],
    [
      'a negative latency',
      { outcome: 'success', httpStatus: 1, latencyMs: -1 },
    ],
    ['a status that is text', { outcome: 'success', httpStatus: '200' }],
  ])('refuses %s as a whole', async (_case, lastCall) => {
    answer([{ ...row, lastCall }]);

    await expect(fetchAiProviders('w')).rejects.toThrow();
  });
});
