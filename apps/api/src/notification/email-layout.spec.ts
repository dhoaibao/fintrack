import { describe, expect, it } from 'vitest';
import { renderEmail, type EmailContent } from './email-layout.js';
import { EMAIL_TOKENS } from './email-theme.js';

const URL = 'https://fintrack.test/verify?token=tok_123';
const ORIGIN = 'https://fintrack.test';
const LOGO = `${ORIGIN}/icon-192.png`;
const SETTINGS = `${ORIGIN}/settings/notifications`;
// 2026-12-31 18:00 in UTC is already 2027-01-01 in Vietnam.
const NOW = new Date('2026-12-31T18:00:00Z');

const CONTENT: EmailContent = {
  to: 'bao@example.com',
  subject: 'Chủ đề',
  origin: ORIGIN,
  label: 'Loại thư',
  heading: 'Tiêu đề',
  body: 'Nội dung',
  meter: { percent: 92, tone: 'warning' },
  rows: [
    { label: 'Đã chi', value: '4.600.000 ₫', strong: true },
    { label: 'Kỳ', value: '01/12 – 31/12' },
  ],
  action: { label: 'Mở trang', url: URL },
  note: 'Ghi chú',
  footer: 'Lý do nhận thư',
  manage: { label: 'Quản lý thông báo', url: SETTINGS },
};

const PLAIN: EmailContent = {
  to: 'bao@example.com',
  subject: 'Chủ đề',
  origin: null,
  label: 'Loại thư',
  heading: 'Tiêu đề',
  body: 'Nội dung',
  footer: 'Lý do nhận thư',
};

/** Every value of one CSS property or attribute in the HTML. */
const valuesOf = (html: string, name: RegExp) =>
  [...html.matchAll(name)].map((match) => match[1]!);

/** Where each text first appears in the HTML, in the order given. */
const positions = (html: string, texts: string[]) =>
  texts.map((text) => html.indexOf(text));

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
      SETTINGS,
    ]);
  });

  it('shows the logo of the origin beside the name', () => {
    expect(message.html.match(/<img\b[^>]*>/g)).toEqual([
      `<img src="${LOGO}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0">`,
    ]);
    expect(message.html).toMatch(/<img[^>]*><\/td><td[^>]*>FinTrack<\/td>/);
  });

  it('shows the name alone without an origin', () => {
    const { html } = renderEmail({ ...CONTENT, origin: null }, NOW);

    expect(html).not.toContain('<img');
    expect(html).toContain('>FinTrack</td>');
  });

  it('reads as a letter from the label to the sign-off', () => {
    const order = positions(message.html, [
      '>Loại thư</p>',
      '>Tiêu đề</h1>',
      '>Xin chào,</p>',
      '>Nội dung</p>',
      '>Đã chi</td>',
      '>Mở trang</a>',
      '>Ghi chú</p>',
      'Trân trọng,<br>',
      'Đội ngũ FinTrack</span>',
      'dán liên kết',
      'Lý do nhận thư',
      '© 2027 FinTrack',
    ]);

    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('aligns nothing to the center', () => {
    expect(message.html).not.toContain('text-align:center');
    expect(message.html).not.toMatch(/<table[^>]*align="center"/);
    // Only the page's one column is centered in the window.
    expect(message.html.match(/align="center"/g)).toHaveLength(1);
  });

  it('sizes the button to its label', () => {
    expect(message.html).toMatch(
      /<table role="presentation"[^>]* style="margin:24px 0 0"><tr><td[^>]*><a [^>]*display:inline-block/,
    );
  });

  it('draws the share used in its tone, over the track', () => {
    expect(message.html).toContain(
      `<td width="92%" height="6" bgcolor="${EMAIL_TOKENS.warning}"`,
    );
    expect(message.html).toContain(
      `<td width="8%" height="6" bgcolor="${EMAIL_TOKENS['surface-3']}"`,
    );

    const full = renderEmail(
      { ...CONTENT, meter: { percent: 140, tone: 'danger' } },
      NOW,
    ).html;
    expect(full).toContain(
      `<td width="100%" height="6" bgcolor="${EMAIL_TOKENS.danger}"`,
    );
    expect(full).not.toContain(`bgcolor="${EMAIL_TOKENS['surface-3']}"`);
  });

  it('sets the strong figure in the color of titles', () => {
    expect(message.html).toMatch(
      new RegExp(`font-weight:700;color:${EMAIL_TOKENS.text}">4\\.600\\.000 ₫`),
    );
    expect(message.html).toMatch(
      new RegExp(
        `font-weight:600;color:${EMAIL_TOKENS['text-2']}">01/12 – 31/12`,
      ),
    );
  });

  it('lets only the plain link break inside a word', () => {
    expect(message.html.match(/word-break:break-all/g)).toHaveLength(1);
    expect(message.html).toMatch(/word-break:break-all;[^"]*"><a href=/);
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
    const listed = [
      '24/30',
      '16/23',
      '14/21',
      '14/20',
      '13/19',
      '12/17',
      '11/14',
    ].map((pair) => pair.replace(/(\d+)\/(\d+)/, '$1px;line-height:$2px'));
    expect(sizes.filter((size) => !listed.includes(size))).toEqual([]);
    const radii: string[] = [
      EMAIL_TOKENS['radius-control'],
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
      label: `t${hostile}`,
      heading: `h${hostile}`,
      body: `y${hostile}`,
      rows: [{ label: `k${hostile}`, value: `v${hostile}` }],
      action: { label: `l${hostile}`, url: `u${hostile}` },
      note: `o${hostile}`,
      footer: `f${hostile}`,
      manage: { label: `m${hostile}`, url: `w${hostile}` },
    });

    expect(html).not.toContain('<b>');
    for (const mark of [
      's',
      't',
      'h',
      'y',
      'k',
      'v',
      'l',
      'u',
      'o',
      'f',
      'm',
    ]) {
      expect(html).toContain(`${mark}&lt;b&gt;&quot;&amp;&#39;`);
    }
    expect(html).toContain('<title>s&lt;b&gt;');
    expect(html).toContain(
      'src="https://x.test/&lt;b&gt;&quot;&amp;&#39;/icon-192.png"',
    );
    expect(valuesOf(html, /href="([^"]*)"/g)).toEqual([
      'u&lt;b&gt;&quot;&amp;&#39;',
      'u&lt;b&gt;&quot;&amp;&#39;',
      'w&lt;b&gt;&quot;&amp;&#39;',
    ]);
  });

  it('says the same in the text, each link alone on its line', () => {
    expect(message.text).toBe(
      [
        'Tiêu đề',
        'Xin chào,',
        'Nội dung',
        'Đã chi: 4.600.000 ₫\nKỳ: 01/12 – 31/12',
        `Mở trang:\n${URL}`,
        'Ghi chú',
        'Trân trọng,\nĐội ngũ FinTrack',
        'Lý do nhận thư',
        `Quản lý thông báo:\n${SETTINGS}`,
      ].join('\n\n'),
    );
    expect(message.text).not.toContain('©');
  });

  it('has no link, bar, or rows when it is given none', () => {
    const plain = renderEmail(PLAIN, NOW);

    expect(plain.html).not.toContain('<a ');
    expect(plain.html).not.toContain('dán liên kết');
    expect(plain.html).not.toContain('height="6"');
    expect(plain.html).not.toContain('border-bottom');
    expect(plain.text).toBe(
      [
        'Tiêu đề',
        'Xin chào,',
        'Nội dung',
        'Trân trọng,\nĐội ngũ FinTrack',
        'Lý do nhận thư',
      ].join('\n\n'),
    );
  });
});
