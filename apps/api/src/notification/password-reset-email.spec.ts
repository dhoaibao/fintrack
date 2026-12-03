import { describe, expect, it } from 'vitest';
import { buildPasswordResetEmail } from './password-reset-email.js';

const URL =
  'http://localhost:3000/api/auth/reset-password/tok_123?callbackURL=%2Freset-password&x="<b>';

describe('buildPasswordResetEmail', () => {
  const message = buildPasswordResetEmail('bao@example.com', URL);

  it('names the reset, how long the link lives, and that it works once', () => {
    expect(message.to).toBe('bao@example.com');
    expect(message.subject).toBe('Đặt lại mật khẩu FinTrack');
    expect(message.text).toContain(URL);
    for (const body of [message.text, message.html]) {
      expect(body).toContain('30 phút');
      expect(body).toContain('chỉ dùng được một lần');
    }
  });

  it('escapes the link in the HTML', () => {
    expect(message.html).toContain('&amp;x=&quot;&lt;b&gt;');
    expect(message.html).not.toContain('"<b>');
  });
});
