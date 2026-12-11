/**
 * The one look of every email (ADR-070, ADR-079, ADR-081): a receipt. A card
 * whose header names the kind of email and when it was sent, the amount the
 * email is about, its figures in a box that ends in a total, and a button;
 * under the card, why the email arrived. Mail clients are the reason for
 * tables and inline styles. The only image is the app icon, served by the app.
 */
import type { Language } from '@fintrack/shared';
import type { EmailMessage } from './email-sender.js';
import { EMAIL_TOKENS as token } from './email-theme.js';
import { escapeHtml } from './escape-html.js';

type Tone = 'warning' | 'danger';

/** A figure of the email: a label at the left, its value at the right. */
export interface EmailRow {
  label: string;
  value: string;
}

/** The amount that a notification is about, set large above the heading. */
export interface EmailAmount {
  label: string;
  /** The number as `formatVnd` writes it, without the ₫. */
  value: string;
  /** A line under the amount, such as the due date. */
  caption: string;
  badge: { text: string; tone: Tone };
}

export interface EmailContent {
  to: string;
  subject: string;
  /**
   * The origin of the app, which serves the logo. Null when it is unknown:
   * the header then shows the name alone.
   */
  origin: string | null;
  /** The kind of email, in the header of the card. */
  label: string;
  amount?: EmailAmount;
  /** A bar of the share used, 0 to 100, under the amount. */
  meter?: { percent: number; tone: Tone };
  heading: string;
  body: string;
  rows?: EmailRow[];
  /** The row that the figures add up to, under a stronger rule. */
  total?: EmailRow;
  action?: { label: string; url: string };
  /** Why the email arrived. */
  footer: string;
  /** A link after the reason, to the setting that sends the email. */
  manage?: { label: string; url: string };
}

/** The words of the layout itself; the rest comes with the content. */
interface LayoutWords {
  fallback: string;
}

const WORDS: Record<Language, LayoutWords> = {
  vi: {
    fallback: 'Nếu nút không mở được, hãy dán liên kết sau vào trình duyệt:',
  },
  en: {
    fallback: 'If the button does not open, paste this link into your browser:',
  },
};

/** The PNG export of the app icon in `apps/web/public`. */
const LOGO_PATH = '/icon-192.png';

const VIETNAM = 'Asia/Ho_Chi_Minh';

// Without quotes, because the stack goes into a quoted attribute.
const FONT = token['font-sans'].replaceAll('"', '');

/** Sizes and line heights are rows of the type tables in `docs/DESIGN.md`. */
function type(size: number, line: number, weight: number, color: string) {
  return `font-family:${FONT};font-size:${size}px;line-height:${line}px;font-weight:${weight};color:${color}`;
}

// Figures line up in their columns, as money does in the app.
const FIGURES = 'font-variant-numeric:tabular-nums';
const BODY = type(14, 21, 500, token['text-2']);
const NOTE = type(13, 19, 500, token['text-muted']);
const SMALL = type(12, 17, 500, token['text-muted']);
const OVERLINE = `letter-spacing:0.06em;text-transform:uppercase;${type(11, 14, 600, token['text-muted'])}`;

const SOFT: Record<Tone, string> = {
  warning: token['warning-soft'],
  danger: token['danger-soft'],
};

function paragraph(style: string, margin: string, value: string) {
  return `<p style="margin:${margin};${style}">${escapeHtml(value)}</p>`;
}

function table(attributes: string, rows: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attributes}>${rows}</table>`;
}

function link(url: string, label: string, color: string) {
  return `<a href="${escapeHtml(url)}" style="color:${color};text-decoration:underline">${escapeHtml(label)}</a>`;
}

function partsOf(now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VIETNAM,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (name: Intl.DateTimeFormatPartTypes) =>
    parts.find((each) => each.type === name)!.value;
  return {
    year: part('year'),
    month: part('month'),
    day: part('day'),
    hour: part('hour'),
    minute: part('minute'),
  };
}

/** The day in Vietnam, as `YYYY-MM-DD`. */
export function vietnamDay(now: Date): string {
  const { year, month, day } = partsOf(now);
  return `${year}-${month}-${day}`;
}

/** The time in Vietnam, as "09:20, 08/12/2026". */
export function vietnamTime(now: Date): string {
  const { year, month, day, hour, minute } = partsOf(now);
  return `${hour}:${minute}, ${day}/${month}/${year}`;
}

/**
 * The logo with the name, as the sidebar shows them. The image has an empty
 * alt because the name beside it already says it, so a client that blocks
 * images shows the name once.
 */
function brand(origin: string | null) {
  const name = `<td valign="middle" style="letter-spacing:-0.02em;${type(16, 23, 700, token.text)}">FinTrack</td>`;
  if (origin === null) return table('', `<tr>${name}</tr>`);
  const logo = `<img src="${escapeHtml(origin + LOGO_PATH)}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0">`;
  return table(
    '',
    `<tr><td valign="middle" style="padding-right:12px">${logo}</td>${name}</tr>`,
  );
}

function header(origin: string | null, label: string, now: Date) {
  return table(
    'width="100%" style="width:100%"',
    `<tr><td valign="middle">${brand(origin)}</td>` +
      `<td align="right" valign="middle" style="text-align:right">` +
      paragraph(OVERLINE, '0 0 4px', label) +
      paragraph(`${SMALL};${FIGURES}`, '0', vietnamTime(now)) +
      '</td></tr>',
  );
}

function badge({ text, tone }: EmailAmount['badge']) {
  return `<span style="display:inline-block;padding:2px 6px;background-color:${SOFT[tone]};border-radius:${token['radius-badge']};${type(12, 16, 600, token[tone])}">${escapeHtml(text)}</span>`;
}

/** The ₫ is muted and smaller than the number, as `AmountText` sets it. */
function amountBlock({ label, value, caption, badge: mark }: EmailAmount) {
  return (
    paragraph(NOTE, '0 0 4px', label) +
    `<p style="margin:0"><span style="letter-spacing:-0.03em;${type(30, 44, 700, token.text)};${FIGURES}">${escapeHtml(value)}</span>` +
    `<span style="${type(18, 26, 700, token['text-muted'])}"> ₫</span></p>` +
    `<p style="margin:4px 0 0;${NOTE};${FIGURES}">${escapeHtml(caption)}&nbsp;&nbsp;${badge(mark)}</p>`
  );
}

/** Cells rather than a nested block, so that Outlook draws the share too. */
function meter({ percent, tone }: NonNullable<EmailContent['meter']>) {
  const used = Math.min(100, Math.max(0, Math.round(percent)));
  const cell = (width: number, color: string) =>
    `<td width="${width}%" height="6" bgcolor="${color}" style="width:${width}%;height:6px;background-color:${color}"></td>`;
  return table(
    'width="100%" style="width:100%;margin:16px 0 0"',
    `<tr>${cell(used, token[tone])}${used < 100 ? cell(100 - used, token['surface-3']) : ''}</tr>`,
  );
}

/** A label keeps its line on a phone; the value beside it wraps instead. */
function details(rows: EmailRow[], total: EmailRow | undefined) {
  const cells = (row: EmailRow, rule: string, label: string, value: string) =>
    `<tr><td valign="top" style="padding:12px 16px 12px 0;white-space:nowrap;${rule}${label}">${escapeHtml(row.label)}</td>` +
    `<td align="right" valign="top" style="padding:12px 0;text-align:right;${rule}${value};${FIGURES}">${escapeHtml(row.value)}</td></tr>`;
  const lines = rows.map((row, index) =>
    cells(
      row,
      index === 0 ? '' : `border-top:1px solid ${token.border};`,
      NOTE,
      type(14, 20, 600, token['text-2']),
    ),
  );
  if (total) {
    lines.push(
      cells(
        total,
        rows.length ? `border-top:1px solid ${token['border-strong']};` : '',
        type(14, 20, 700, token.text),
        `letter-spacing:-0.02em;${type(18, 26, 700, token.text)}`,
      ),
    );
  }
  return table(
    `width="100%" bgcolor="${token['surface-2']}" style="width:100%;margin:20px 0 0;background-color:${token['surface-2']};border-radius:${token['radius-notice']}"`,
    `<tr><td style="padding:8px 20px">${table('width="100%" style="width:100%"', lines.join(''))}</td></tr>`,
  );
}

/** Sized to its label, 44px tall: 12px above and below a 20px line. */
function button({ label, url }: { label: string; url: string }) {
  // Outlook ignores the padding of a link, so the cell repeats it for it.
  return table(
    'style="margin:24px 0 0"',
    `<tr><td bgcolor="${token.primary}" style="background-color:${token.primary};border-radius:${token['radius-control']};mso-padding-alt:12px 20px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;text-decoration:none;${type(14, 20, 600, token['on-primary'])}">${escapeHtml(label)}</a></td></tr>`,
  );
}

/** The link in plain sight, for when the button does not open. */
function fallback(url: string, language: Language) {
  return (
    paragraph(SMALL, '24px 0 4px', WORDS[language].fallback) +
    // Only the link may break anywhere: words of the sentence must not.
    `<p style="margin:0;word-break:break-all;${SMALL}">${link(url, url, token.primary)}</p>`
  );
}

function htmlOf(content: EmailContent, now: Date, language: Language) {
  const { subject, origin, label, amount, meter: share, heading } = content;
  const { body, rows = [], total, action, footer, manage } = content;
  const lead = amount
    ? amountBlock(amount) +
      (share ? meter(share) : '') +
      `<h1 style="margin:24px 0 8px;${type(16, 23, 700, token.text)}">${escapeHtml(heading)}</h1>`
    : `<h1 style="margin:0 0 8px;letter-spacing:-0.025em;${type(24, 30, 700, token.text)}">${escapeHtml(heading)}</h1>`;
  const inner = [
    lead,
    paragraph(BODY, '0', body),
    rows.length || total ? details(rows, total) : '',
    action ? button(action) + fallback(action.url, language) : '',
  ].join('');
  const reason =
    escapeHtml(footer) +
    (manage ? ` ${link(manage.url, manage.label, token['text-muted'])}` : '');
  const card = table(
    'width="100%" style="width:100%"',
    `<tr><td style="padding:20px 32px;border-bottom:1px solid ${token.border}">${header(origin, label, now)}</td></tr>` +
      `<tr><td style="padding:32px;word-break:break-word">${inner}</td></tr>`,
  );
  const column = table(
    'width="600" style="width:100%;max-width:600px"',
    `<tr><td bgcolor="${token.surface}" style="background-color:${token.surface};border:1px solid ${token.border};border-radius:${token['radius-card']}">${card}</td></tr>` +
      `<tr><td style="padding:20px 8px 0;word-break:break-word">` +
      `<p style="margin:0 0 8px;${SMALL}">${reason}</p>` +
      paragraph(SMALL, '0', `© ${partsOf(now).year} FinTrack`) +
      '</td></tr>',
  );
  return [
    '<!DOCTYPE html>',
    `<html lang="${language}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    '<meta name="supported-color-schemes" content="light">',
    `<title>${escapeHtml(subject)}</title>`,
    '</head>',
    `<body style="margin:0;padding:0;background-color:${token.bg}">`,
    table(
      `width="100%" bgcolor="${token.bg}" style="width:100%;background-color:${token.bg}"`,
      `<tr><td align="center" style="padding:32px 16px">${column}</td></tr>`,
    ),
    '</body>',
    '</html>',
  ].join('');
}

/** A link stands alone on its line, so that every client and test finds it. */
function textOf(content: EmailContent) {
  const { amount, heading, body, rows = [], total, action } = content;
  const { footer, manage } = content;
  return [
    amount &&
      `${amount.label}: ${amount.value} ₫\n${amount.caption} · ${amount.badge.text}`,
    heading,
    body,
    [...rows, ...(total ? [total] : [])]
      .map((row) => `${row.label}: ${row.value}`)
      .join('\n'),
    action && `${action.label}:\n${action.url}`,
    footer,
    manage && `${manage.label}:\n${manage.url}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function renderEmail(
  content: EmailContent,
  now: Date = new Date(),
  language: Language = 'vi',
): EmailMessage {
  return {
    to: content.to,
    subject: content.subject,
    text: textOf(content),
    html: htmlOf(content, now, language),
  };
}
