import { describe, expect, it, vi } from 'vitest';
import { BrevoEmailSender } from './brevo-email-sender.js';
import { buildVerificationEmail } from './verification-email.js';

describe('BrevoEmailSender', () => {
  it('sends the transactional email payload through BrevoClient without real network access', async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fakeFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      calls.push({ url, init });
      return new Response(JSON.stringify({ messageId: '<msg-1@brevo.test>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    });

    const sender = new BrevoEmailSender({
      apiKey: 'test-brevo-key',
      fromEmail: 'noreply@fintrack.test',
      fetch: fakeFetch,
    });

    const message = buildVerificationEmail(
      'bao@example.com',
      'http://localhost:3000/api/auth/verify-email?token=tok_123&callbackURL=/',
      'http://localhost:3000',
    );
    await sender.send(message);

    expect(fakeFetch).toHaveBeenCalledOnce();
    const call = calls[0]!;
    expect(call.url).toContain('/v3/smtp/email');
    expect(call.init?.method).toBe('POST');
    const headers = new Headers(call.init?.headers);
    expect(headers.get('api-key')).toBe('test-brevo-key');
    const payload = JSON.parse(String(call.init?.body)) as Record<
      string,
      unknown
    >;
    expect(payload).toEqual({
      sender: { email: 'noreply@fintrack.test', name: 'FinTrack' },
      to: [{ email: 'bao@example.com' }],
      subject: 'Xác thực email tài khoản FinTrack',
      textContent: expect.stringContaining(
        'http://localhost:3000/api/auth/verify-email?token=tok_123&callbackURL=/',
      ),
      htmlContent: expect.stringContaining(
        'href="http://localhost:3000/api/auth/verify-email?token=tok_123&amp;callbackURL=/"',
      ),
    });
  });

  it('makes one request when Brevo answers with an error', async () => {
    const fakeFetch = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ message: 'down' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const sender = new BrevoEmailSender({
      apiKey: 'test-brevo-key',
      fromEmail: 'noreply@fintrack.test',
      fetch: fakeFetch,
    });

    await expect(
      sender.send({
        to: 'bao@example.com',
        subject: 'Chủ đề',
        text: 'Nội dung',
        html: '<p>Nội dung</p>',
      }),
    ).rejects.toThrow();

    expect(fakeFetch).toHaveBeenCalledOnce();
  });
});
