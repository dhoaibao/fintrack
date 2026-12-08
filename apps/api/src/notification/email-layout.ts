/**
 * The one look of every email (ADR-070, ADR-079, ADR-080): a letter. The logo
 * and the name, then a card that reads from the top left like a letter, and
 * why the email arrived. Mail clients are the reason for tables and inline
 * styles. The only image is the app icon, served by the app itself.
 */
import type { EmailMessage } from './email-sender.js';
import { EMAIL_TOKENS as token } from './email-theme.js';
import { escapeHtml } from './escape-html.js';

/** A figure of the email: a label at the left, its value at the right. */
export interface EmailRow {
  label: string;
  value: string;
  /** The figure the email is about, set in the color of titles. */
  strong?: boolean;
}

export interface EmailContent {
  to: string;
  subject: string;
  /**
   * The origin of the app, which serves the logo. Null when it is unknown:
   * the header then shows the name alone.
   */
  origin: string | null;
  /** The kind of email, over the heading. */
  label: string;
  heading: string;
  body: string;
  /** A bar of the share used, 0 to 100; `danger` once a limit is reached. */
  meter?: { percent: number; tone: 'warning' | 'danger' };
  rows?: EmailRow[];
  action?: { label: string; url: string };
  /** A line under the button. */
  note?: string;
  /** Why the email arrived. */
  footer: string;
  /** A link after the reason, to the setting that sends the email. */
  manage?: { label: string; url: string };
}

const GREETING = 'Xin chào,';
const SIGN_OFF = ['Trân trọng,', 'Đội ngũ FinTrack'] as const;
const FALLBACK = 'Nếu nút không mở được, hãy dán liên kết sau vào trình duyệt:';

/** The PNG export of the app icon in `apps/web/public`. */
const LOGO_PATH = '/icon-192.png';

// Without quotes, because the stack goes into a quoted attribute.
const FONT = token['font-sans'].replaceAll('"', '');

/** Sizes and line heights are rows of the type tables in `docs/DESIGN.md`. */
function type(size: number, line: number, weight: number, color: string) {
  return `font-family:${FONT};font-size:${size}px;line-height:${line}px;font-weight:${weight};color:${color}`;
}

const BODY = type(14, 21, 500, token['text-2']);
const NOTE = type(13, 19, 500, token['text-muted']);
const SMALL = type(12, 17, 500, token['text-muted']);

function paragraph(style: string, margin: string, value: string) {
  return `<p style="margin:${margin};${style}">${escapeHtml(value)}</p>`;
}

function table(attributes: string, rows: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attributes}>${rows}</table>`;
}

function link(url: string, label: string, color: string) {
  return `<a href="${escapeHtml(url)}" style="color:${color};text-decoration:underline">${escapeHtml(label)}</a>`;
}

/** The copyright year, in Vietnam where the users are. */
function yearOf(now: Date) {
  return new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).format(now);
}

/**
 * The logo with the name, as the sidebar shows them. The image has an empty
 * alt because the name beside it already says it, so a client that blocks
 * images shows the name once.
 */
function header(origin: string | null) {
  const name = `<td valign="middle" style="letter-spacing:-0.02em;${type(16, 23, 700, token.text)}">FinTrack</td>`;
  if (origin === null) return table('', `<tr>${name}</tr>`);
  const logo = `<img src="${escapeHtml(origin + LOGO_PATH)}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0">`;
  return table(
    '',
    `<tr><td valign="middle" style="padding-right:12px">${logo}</td>${name}</tr>`,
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

function rowTable(rows: EmailRow[]) {
  const line = `border-bottom:1px solid ${token.border}`;
  return table(
    `width="100%" style="width:100%;margin:16px 0 0;border-top:1px solid ${token.border}"`,
    rows
      .map(
        ({ label, value, strong }) =>
          `<tr><td valign="top" style="padding:12px 16px 12px 0;${line};${NOTE}">${escapeHtml(label)}</td>` +
          `<td align="right" valign="top" style="padding:12px 0;text-align:right;${line};${type(14, 20, strong ? 700 : 600, strong ? token.text : token['text-2'])}">${escapeHtml(value)}</td></tr>`,
      )
      .join(''),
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

/** The link in plain sight, for when the button does not open, under a rule. */
function fallback(url: string) {
  return (
    `<div style="margin:32px 0 0;padding:24px 0 0;border-top:1px solid ${token.border}">` +
    paragraph(SMALL, '0 0 4px', FALLBACK) +
    // Only the link may break anywhere: words of the sentence must not.
    `<p style="margin:0;word-break:break-all;${SMALL}">${link(url, url, token.primary)}</p>` +
    '</div>'
  );
}

function htmlOf(content: EmailContent, now: Date) {
  const { subject, origin, label, heading, body, meter: share } = content;
  const { rows, action, note, footer, manage } = content;
  const card = [
    `<p style="margin:0 0 12px;letter-spacing:0.06em;text-transform:uppercase;${type(11, 14, 600, token.primary)}">${escapeHtml(label)}</p>`,
    `<h1 style="margin:0 0 16px;letter-spacing:-0.025em;${type(24, 30, 700, token.text)}">${escapeHtml(heading)}</h1>`,
    paragraph(BODY, '0 0 12px', GREETING),
    paragraph(BODY, '0', body),
    share ? meter(share) : '',
    rows?.length ? rowTable(rows) : '',
    action ? button(action) : '',
    note ? paragraph(NOTE, '16px 0 0', note) : '',
    `<p style="margin:32px 0 0;${BODY}">${escapeHtml(SIGN_OFF[0])}<br><span style="font-weight:700;color:${token.text}">${escapeHtml(SIGN_OFF[1])}</span></p>`,
    action ? fallback(action.url) : '',
  ].join('');
  const reason =
    escapeHtml(footer) +
    (manage ? ` ${link(manage.url, manage.label, token['text-muted'])}` : '');
  const column = table(
    'width="600" style="width:100%;max-width:600px"',
    `<tr><td style="padding:0 0 24px">${header(origin)}</td></tr>` +
      `<tr><td bgcolor="${token.surface}" style="padding:32px;word-break:break-word;background-color:${token.surface};border:1px solid ${token.border};border-radius:${token['radius-card']}">${card}</td></tr>` +
      `<tr><td style="padding:24px 8px 0;word-break:break-word">` +
      `<p style="margin:0 0 8px;${SMALL}">${reason}</p>` +
      paragraph(SMALL, '0', `© ${yearOf(now)} FinTrack`) +
      '</td></tr>',
  );
  return [
    '<!DOCTYPE html>',
    '<html lang="vi">',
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
  const { heading, body, rows, action, note, footer, manage } = content;
  return [
    heading,
    GREETING,
    body,
    rows?.map((row) => `${row.label}: ${row.value}`).join('\n'),
    action && `${action.label}:\n${action.url}`,
    note,
    SIGN_OFF.join('\n'),
    footer,
    manage && `${manage.label}:\n${manage.url}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function renderEmail(
  content: EmailContent,
  now: Date = new Date(),
): EmailMessage {
  return {
    to: content.to,
    subject: content.subject,
    text: textOf(content),
    html: htmlOf(content, now),
  };
}
