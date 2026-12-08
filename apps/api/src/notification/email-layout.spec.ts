import { describe, expect, it } from 'vitest';
import { renderEmail, type EmailContent } from './email-layout.js';
import { EMAIL_TOKENS } from './email-theme.js';

const URL = 'https://fintrack.test/verify?token=tok_123';
const ORIGIN = 'https://fintrack.test';
const LOGO = `${ORIGIN}/icon-192.png`;
// 2026-12-31 18:00 in UTC is already 2027-01-01 in Vietnam.
const NOW = new Date('2026-12-31T18:00:00Z');

const CONTENT: EmailContent = {
  to: 'bao@example.com',
  subject: 'Chủ đề',
  origin: ORIGIN,
  heading: 'Tiêu đề',
  notice: 'Số liệu',
  body: 'Nội dung',
  action: { label: 'Mở trang', url: URL },
  note: 'Ghi chú',
  footer: 'Lý do nhận thư',
};

/** Every value of one CSS property or attribute in the HTML. */
const valuesOf = (html: string, name: RegExp) =>
  [...html.matchAll(name)].map((match) => match[1]!);

describe('the layout of an email', () => {
  const message = renderEmail(CONTENT, NOW);

  it('keeps the address and the subject as given', () => {
    expect(message.to).toBe('bao@example.com');
    expect(message.subject).toBe('Chủ đề');
  });

  it('is a Vietnamese document of tables that loads only the logo', () => {
    expect(message.html).toMatch(/^<!DOCTYPE html><html lang="vi">/);
    expect(message.html).toContain('<table role="presentation"');
    expect(message.html).not.toMatch(/<(link|style|script)\b/);
    expect(message.html).not.toContain('var(--');
    expect(message.html).not.toContain('url(');
    expect(message.html.match(/https?:\/\/[^"<\s]+/g)).toEqual([
      LOGO,
      URL,
      URL,
      URL,
    ]);
  });

  it('shows the logo of the origin beside the name', () => {
    expect(message.html.match(/<img\b[^>]*>/g)).toEqual([
      `<img src="${LOGO}" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0">`,
    ]);
    expect(message.html).toMatch(/<img[^>]*><\/td><td[^>]*>FinTrack<\/td>/);
  });

  it('shows the name alone without an origin', () => {
    const { html } = renderEmail({ ...CONTENT, origin: null }, NOW);

    expect(html).not.toContain('<img');
    expect(html).toContain('>FinTrack</td>');
  });

  it('marks the card with the primary bar and spans it with the button', () => {
    expect(message.html).toContain(
      `border-top:3px solid ${EMAIL_TOKENS.primary}`,
    );
    expect(message.html).toMatch(
      /<table[^>]*width="100%"[^>]*><tr><td[^>]*><a [^>]*display:block/,
    );
  });

  it('lets only the plain link break inside a word', () => {
    expect(message.html.match(/word-break:break-all/g)).toHaveLength(1);
    expect(message.html).toMatch(/word-break:break-all;[^"]*"><a href=/);
  });

  it('ends with the reason and the year in Vietnam', () => {
    const reason = message.html.indexOf('Lý do nhận thư');
    const copyright = message.html.indexOf('© 2027 FinTrack');

    expect(reason).toBeGreaterThan(-1);
    expect(copyright).toBeGreaterThan(reason);
    expect(message.text).not.toContain('©');
  });

  it('takes colors, font, sizes, and radii from the lists', () => {
    const { html } = message;
    const colors = valuesOf(html, /(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi);
    const tokens: string[] = Object.values(EMAIL_TOKENS);
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.filter((color) => !tokens.includes(color))).toEqual([]);

    expect(new Set(valuesOf(html, /font-family:([^;"]+)/g))).toEqual(
      new Set(['Inter, system-ui, sans-serif']),
    );
    const sizes = valuesOf(html, /font-size:(\d+px;line-height:\d+px)/g);
    expect(sizes).toHaveLength(valuesOf(html, /font-size:(\d+)/g).length);
    const listed = ['20/29', '18/26', '14/21', '14/20', '12/16'].map((pair) =>
      pair.replace(/(\d+)\/(\d+)/, '$1px;line-height:$2px'),
    );
    expect(sizes.filter((size) => !listed.includes(size))).toEqual([]);
    const radii: string[] = [
      EMAIL_TOKENS['radius-control'],
      EMAIL_TOKENS['radius-notice'],
      EMAIL_TOKENS['radius-card'],
    ];
    expect(
      valuesOf(html, /border-radius:([^;"]+)/g).filter(
        (radius) => !radii.includes(radius),
      ),
    ).toEqual([]);
  });

  it('escapes every value, in the title and the links too', () => {
    const hostile = '<b>"&\'';
    const { html } = renderEmail({
      to: 'bao@example.com',
      subject: `s${hostile}`,
      origin: `https://x.test/${hostile}`,
      heading: `h${hostile}`,
      notice: `n${hostile}`,
      body: `y${hostile}`,
      action: { label: `l${hostile}`, url: `u${hostile}` },
      note: `o${hostile}`,
      footer: `f${hostile}`,
    });

    expect(html).not.toContain('<b>');
    for (const mark of ['s', 'h', 'n', 'y', 'l', 'u', 'o', 'f']) {
      expect(html).toContain(`${mark}&lt;b&gt;&quot;&amp;&#39;`);
    }
    expect(html).toContain('<title>s&lt;b&gt;');
    expect(html).toContain(
      'src="https://x.test/&lt;b&gt;&quot;&amp;&#39;/icon-192.png"',
    );
    expect(valuesOf(html, /href="([^"]*)"/g)).toEqual([
      'u&lt;b&gt;&quot;&amp;&#39;',
      'u&lt;b&gt;&quot;&amp;&#39;',
    ]);
  });

  it('puts the link alone on its line in the text', () => {
    expect(message.text).toBe(
      [
        'Tiêu đề',
        'Số liệu',
        'Nội dung',
        `Mở trang:\n${URL}`,
        'Ghi chú',
        'Lý do nhận thư',
      ].join('\n\n'),
    );
  });

  it('has no link at all without an action', () => {
    const plain = renderEmail({
      to: 'bao@example.com',
      subject: 'Chủ đề',
      origin: null,
      heading: 'Tiêu đề',
      body: 'Nội dung',
      footer: 'Lý do nhận thư',
    });

    expect(plain.html).not.toContain('<a ');
    expect(plain.html).not.toContain('dán liên kết');
    expect(plain.text).toBe('Tiêu đề\n\nNội dung\n\nLý do nhận thư');
  });
});
