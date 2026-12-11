import { describe, expect, it } from 'vitest';
import {
  renderEmail,
  vietnamDay,
  vietnamTime,
  type EmailContent,
} from './email-layout.js';
import { EMAIL_TOKENS } from './email-theme.js';

const URL = 'https://fintrack.test/debts/d1';
const ORIGIN = 'https://fintrack.test';
const LOGO = `${ORIGIN}/icon-192.png`;
const SETTINGS = `${ORIGIN}/settings/notifications`;
// 2026-12-31 18:05 in UTC is already 2027-01-01 01:05 in Vietnam.
const NOW = new Date('2026-12-31T18:05:00Z');

const CONTENT: EmailContent = {
  to: 'bao@example.com',
  subject: 'Chủ đề',
  origin: ORIGIN,
  label: 'Loại thư',
  amount: {
    label: 'Số tiền cần trả',
    value: '6.420.000',
    caption: 'Hạn trả 15/01/2027',
    badge: { text: 'Còn 14 ngày', tone: 'warning' },
  },
  meter: { percent: 92, tone: 'warning' },
  heading: 'Tiêu đề',
  body: 'Nội dung',
  rows: [
    { label: 'Khoản nợ', value: 'VIB' },
    { label: 'Hạn trả', value: '15/01/2027' },
  ],
  total: { label: 'Cần trả', value: '6.420.000 ₫' },
  action: { label: 'Mở trang', url: URL },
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

describe('the time of an email', () => {
  it('is the day and time in Vietnam', () => {
    expect(vietnamDay(NOW)).toBe('2027-01-01');
    expect(vietnamTime(NOW)).toBe('01:05, 01/01/2027');
    expect(vietnamTime(new Date('2026-12-08T02:20:00Z'))).toBe(
      '09:20, 08/12/2026',
    );
  });
});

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

  it('reads as a receipt from the header to the footer', () => {
    const order = positions(message.html, [
      '>FinTrack</td>',
      '>Loại thư</p>',
      '>01:05, 01/01/2027</p>',
      '>Số tiền cần trả</p>',
      '>6.420.000</span>',
      'Hạn trả 15/01/2027&nbsp;',
      '>Còn 14 ngày</span>',
      'height="6"',
      '>Tiêu đề</h1>',
      '>Nội dung</p>',
      '>Khoản nợ</td>',
      '>Cần trả</td>',
      '>Mở trang</a>',
      'dán liên kết',
      'Lý do nhận thư',
      '>Quản lý thông báo</a>',
      '© 2027 FinTrack',
    ]);

    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('sets the amount large, its ₫ muted and smaller', () => {
    expect(message.html).toContain(
      `font-size:30px;line-height:44px;font-weight:700;color:${EMAIL_TOKENS.text};font-variant-numeric:tabular-nums">6.420.000</span>`,
    );
    expect(message.html).toContain(
      `font-size:18px;line-height:26px;font-weight:700;color:${EMAIL_TOKENS['text-muted']}"> ₫</span>`,
    );
  });

  it('colors the badge and the bar by their tone', () => {
    expect(message.html).toContain(
      `background-color:${EMAIL_TOKENS['warning-soft']};border-radius:${EMAIL_TOKENS['radius-badge']};`,
    );
    expect(message.html).toContain(
      `<td width="92%" height="6" bgcolor="${EMAIL_TOKENS.warning}"`,
    );
    expect(message.html).toContain(
      `<td width="8%" height="6" bgcolor="${EMAIL_TOKENS['surface-3']}"`,
    );

    const late = renderEmail(
      {
        ...CONTENT,
        amount: {
          ...CONTENT.amount!,
          badge: { text: 'Quá hạn', tone: 'danger' },
        },
        meter: { percent: 140, tone: 'danger' },
      },
      NOW,
    ).html;
    expect(late).toContain(
      `background-color:${EMAIL_TOKENS['danger-soft']};border-radius:${EMAIL_TOKENS['radius-badge']};`,
    );
    expect(late).toContain(
      `<td width="100%" height="6" bgcolor="${EMAIL_TOKENS.danger}"`,
    );
    expect(late).not.toContain(`bgcolor="${EMAIL_TOKENS['surface-3']}"`);
  });

  it('puts the figures in a box that ends in its total', () => {
    expect(message.html).toContain(
      `bgcolor="${EMAIL_TOKENS['surface-2']}" style="width:100%;margin:20px 0 0;background-color:${EMAIL_TOKENS['surface-2']};border-radius:${EMAIL_TOKENS['radius-notice']}"`,
    );
    expect(message.html).toMatch(
      new RegExp(
        `border-top:1px solid ${EMAIL_TOKENS['border-strong']};[^"]*font-weight:700[^>]*>Cần trả</td>`,
      ),
    );
    expect(message.html).toMatch(
      /font-size:18px;line-height:26px;font-weight:700;[^"]*tabular-nums">6\.420\.000 ₫<\/td>/,
    );
  });

  it('gives an account email a large heading and no amount', () => {
    const { html } = renderEmail(PLAIN, NOW);

    expect(html).toMatch(
      /<h1 style="margin:0 0 8px;letter-spacing:-0.025em;font-family:[^;]+;font-size:24px;line-height:30px/,
    );
    expect(html).not.toContain('font-size:30px');
    expect(html).not.toContain('height="6"');
    expect(html).not.toContain(EMAIL_TOKENS['surface-2']);
  });

  it('sizes the button to its label', () => {
    expect(message.html).toMatch(
      /<table role="presentation"[^>]* style="margin:24px 0 0"><tr><td[^>]*><a [^>]*display:inline-block/,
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
      '30/44',
      '18/26',
      '16/23',
      '14/21',
      '14/20',
      '13/19',
      '12/17',
      '12/16',
      '11/14',
    ].map((pair) => pair.replace(/(\d+)\/(\d+)/, '$1px;line-height:$2px'));
    expect(sizes.filter((size) => !listed.includes(size))).toEqual([]);
    const radii: string[] = [
      EMAIL_TOKENS['radius-badge'],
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
      label: `t${hostile}`,
      amount: {
        label: `a${hostile}`,
        value: `n${hostile}`,
        caption: `c${hostile}`,
        badge: { text: `b${hostile}`, tone: 'warning' },
      },
      heading: `h${hostile}`,
      body: `y${hostile}`,
      rows: [{ label: `k${hostile}`, value: `v${hostile}` }],
      total: { label: `g${hostile}`, value: `z${hostile}` },
      action: { label: `l${hostile}`, url: `u${hostile}` },
      footer: `f${hostile}`,
      manage: { label: `m${hostile}`, url: `w${hostile}` },
    });

    expect(html).not.toContain('<b>');
    const marks = 'stacbhykvgzlufm'.split('');
    for (const mark of marks) {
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
        'Số tiền cần trả: 6.420.000 ₫\nHạn trả 15/01/2027 · Còn 14 ngày',
        'Tiêu đề',
        'Nội dung',
        'Khoản nợ: VIB\nHạn trả: 15/01/2027\nCần trả: 6.420.000 ₫',
        `Mở trang:\n${URL}`,
        'Lý do nhận thư',
        `Quản lý thông báo:\n${SETTINGS}`,
      ].join('\n\n'),
    );
    expect(message.text).not.toContain('©');
  });

  it('has no link, amount, or box when it is given none', () => {
    const plain = renderEmail(PLAIN, NOW);

    expect(plain.html).not.toContain('<a ');
    expect(plain.html).not.toContain('dán liên kết');
    expect(plain.text).toBe('Tiêu đề\n\nNội dung\n\nLý do nhận thư');
  });
});

describe('the layout of an English email', () => {
  const content: EmailContent = {
    to: 'bao@example.com',
    subject: 'Subject',
    origin: ORIGIN,
    label: 'Kind',
    heading: 'Heading',
    body: 'Body',
    action: { label: 'Open', url: URL },
    footer: 'Reason',
  };
  const message = renderEmail(content, NOW, 'en');

  it('says so in the document and in the line over the plain link', () => {
    expect(message.html).toMatch(/^<!DOCTYPE html><html lang="en">/);
    expect(message.html).toContain(
      '>If the button does not open, paste this link into your browser:</p>',
    );
    expect(message.html).toContain('>01:05, 01/01/2027</p>');
    expect(message.subject).toBe('Subject');
    expect(message.text).toBe(`Heading\n\nBody\n\nOpen:\n${URL}\n\nReason`);
    expect(message.html).not.toMatch(/[À-ỹ]/);
  });

  it('is the Vietnamese one when asked for it or for nothing', () => {
    expect(renderEmail(content, NOW, 'vi')).toEqual(renderEmail(content, NOW));
  });
});
