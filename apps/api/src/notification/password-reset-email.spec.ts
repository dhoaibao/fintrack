import { describe, expect, it } from 'vitest';
import { buildPasswordResetEmail } from './password-reset-email.js';

const URL =
  'http://localhost:3000/api/auth/reset-password/tok_123?callbackURL=%2Freset-password&x="<b>';

describe('buildPasswordResetEmail', () => {
  const message = buildPasswordResetEmail(
    'bao@example.com',
    URL,
    'http://localhost:3000',
    new Date('2026-12-08T02:20:00Z'),
  );

  it('names the reset, how long the link lives, and that it works once', () => {
    expect(message.to).toBe('bao@example.com');
    expect(message.subject).toBe('Đặt lại mật khẩu FinTrack');
    expect(message.text).toContain(URL);
    for (const body of [message.text, message.html]) {
      expect(body).toContain('30 phút');
      expect(body).toContain('chỉ dùng được một lần');
    }
  });

  it('has a button, and the link in plain sight under it', () => {
    expect(message.html).toContain('>Đặt mật khẩu mới</a>');
    expect(message.html.match(/href="http/g)).toHaveLength(2);
    expect(message.html).toContain('&lt;b&gt;</a>');
  });

  it('names its kind over the heading', () => {
    expect(message.html).toContain('>Bảo mật tài khoản</p>');
  });

  it('names the account and the time of the request', () => {
    expect(message.text).toContain(
      [
        'Tài khoản: bao@example.com',
        'Thời gian yêu cầu: 09:20, 08/12/2026',
        'Hiệu lực: 30 phút, chỉ dùng được một lần',
      ].join('\n'),
    );
    expect(message.html).toContain('>bao@example.com</td>');
  });

  it('shows the logo that the origin serves', () => {
    expect(message.html).toContain(
      '<img src="http://localhost:3000/icon-192.png"',
    );
  });

  it('puts the link alone on its line in the text', () => {
    expect(message.text.split('\n')).toContain(URL);
  });

  it('escapes the link in the HTML', () => {
    expect(message.html).toContain('&amp;x=&quot;&lt;b&gt;');
    expect(message.html).not.toContain('"<b>');
  });
});
