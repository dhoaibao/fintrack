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

  it('greets once, in the layout', () => {
    expect(message.html.match(/Xin chào/g)).toHaveLength(1);
    expect(message.text.match(/Xin chào/g)).toHaveLength(1);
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
