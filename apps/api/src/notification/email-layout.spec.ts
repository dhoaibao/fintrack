import { describe, expect, it } from 'vitest';
import { renderEmail, type EmailContent } from './email-layout.js';
import { EMAIL_TOKENS } from './email-theme.js';

const URL = 'https://fintrack.test/verify?token=tok_123';

const CONTENT: EmailContent = {
  to: 'bao@example.com',
  subject: 'Chủ đề',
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
  const message = renderEmail(CONTENT);

  it('keeps the address and the subject as given', () => {
    expect(message.to).toBe('bao@example.com');
    expect(message.subject).toBe('Chủ đề');
  });

  it('is a Vietnamese document of tables with nothing loaded from outside', () => {
    expect(message.html).toMatch(/^<!DOCTYPE html><html lang="vi">/);
    expect(message.html).toContain('<table role="presentation"');
    expect(message.html).not.toMatch(/<(img|link|style|script)\b/);
    expect(message.html).not.toContain('var(--');
    expect(message.html).not.toContain('url(');
    expect(message.html.match(/https?:\/\/[^"<\s]+/g)).toEqual([URL, URL, URL]);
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
    const listed = ['18/26', '16/23', '14/21', '14/20', '12/16'].map((pair) =>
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
      heading: 'Tiêu đề',
      body: 'Nội dung',
      footer: 'Lý do nhận thư',
    });

    expect(plain.html).not.toContain('<a ');
    expect(plain.html).not.toContain('dán liên kết');
    expect(plain.text).toBe('Tiêu đề\n\nNội dung\n\nLý do nhận thư');
  });
});
