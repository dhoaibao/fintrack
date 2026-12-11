import { describe, expect, it } from 'vitest';
import { buildVerificationEmail } from './verification-email.js';

const URL =
  'http://localhost:3000/api/auth/verify-email?token=tok_123&callbackURL=%2F&x="<b>';
const SAFE_URL =
  'http://localhost:3000/api/auth/verify-email?token=tok_123&amp;callbackURL=%2F&amp;x=&quot;&lt;b&gt;';

describe('buildVerificationEmail', () => {
  const message = buildVerificationEmail(
    'bao@example.com',
    URL,
    'http://localhost:3000',
    new Date('2026-12-08T02:20:00Z'),
  );

  it('keeps its subject', () => {
    expect(message.to).toBe('bao@example.com');
    expect(message.subject).toBe('Xác thực email tài khoản FinTrack');
  });

  it('has a button, and the link in plain sight under it', () => {
    expect(message.html).toContain('>Xác thực email</a>');
    expect(message.html.split(`href="${SAFE_URL}"`)).toHaveLength(3);
    expect(message.html).toContain(`>${SAFE_URL}</a>`);
    expect(message.html).not.toContain('"<b>');
  });

  it('names its kind over the heading', () => {
    expect(message.html).toContain('>Xác thực tài khoản</p>');
  });

  it('names the account and the time of the request', () => {
    expect(message.text).toContain(
      [
        'Tài khoản: bao@example.com',
        'Thời gian yêu cầu: 09:20, 08/12/2026',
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
});

describe('buildVerificationEmail in English', () => {
  const build = (language?: 'vi' | 'en') =>
    buildVerificationEmail(
      'bao@example.com',
      URL,
      'http://localhost:3000',
      new Date('2026-12-08T02:20:00Z'),
      language,
    );
  const message = build('en');

  it('writes the subject, the text, and the document in English', () => {
    expect(message.subject).toBe('Verify the email of your FinTrack account');
    expect(message.html).toContain('<html lang="en">');
    expect(message.html).toContain('>Account verification</p>');
    expect(message.html).toContain('>Verify email</a>');
    expect(message.text).toContain(
      'Account: bao@example.com\nRequested at: 09:20, 08/12/2026',
    );
    for (const body of [message.subject, message.text, message.html]) {
      expect(body).not.toMatch(/[À-ỹ]/);
      expect(body).not.toMatch(/\b(cho|xem|trang|sau)\b/i);
    }
  });

  it('stays Vietnamese when asked for it or for nothing', () => {
    expect(build('vi')).toEqual(build());
  });
});
