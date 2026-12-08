/**
 * The one look of every email (ADR-070, ADR-079): the logo and the name, a
 * card, and why the email arrived. Mail clients are the reason for tables and
 * inline styles. The only image is the app icon, served by the app itself.
 */
import type { EmailMessage } from './email-sender.js';
import { EMAIL_TOKENS as token } from './email-theme.js';
import { escapeHtml } from './escape-html.js';

export interface EmailContent {
  to: string;
  subject: string;
  /**
   * The origin of the app, which serves the logo. Null when it is unknown:
   * the header then shows the name alone.
   */
  origin: string | null;
  heading: string;
  /** The figures that the email is about, set apart on the warning ground. */
  notice?: string;
  body: string;
  action?: { label: string; url: string };
  /** A line under the button. */
  note?: string;
  /** Why the email arrived. */
  footer: string;
}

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
const CAPTION = type(12, 16, 500, token['text-muted']);

function paragraph(style: string, margin: string, value: string) {
  return `<p style="margin:${margin};${style}">${escapeHtml(value)}</p>`;
}

function table(attributes: string, rows: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attributes}>${rows}</table>`;
}

/** The copyright year, in Vietnam where the users are. */
function yearOf(now: Date) {
  return new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).format(now);
}

/**
 * The logo with the name, as the auth panel shows them. The image has an empty
 * alt because the name beside it already says it, so a client that blocks
 * images shows the name once.
 */
function header(origin: string | null) {
  const name = `<td valign="middle" style="letter-spacing:-0.02em;${type(20, 29, 700, token.text)}">FinTrack</td>`;
  if (origin === null) return table('align="center"', `<tr>${name}</tr>`);
  const logo = `<img src="${escapeHtml(origin + LOGO_PATH)}" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0">`;
  return table(
    'align="center"',
    `<tr><td valign="middle" style="padding-right:12px">${logo}</td>${name}</tr>`,
  );
}

function noticeBox(value: string) {
  return table(
    'width="100%" style="width:100%;margin:0 0 16px"',
    `<tr><td align="center" bgcolor="${token['warning-soft']}" style="padding:12px 16px;text-align:center;background-color:${token['warning-soft']};border:1px solid ${token['warning-border']};border-radius:${token['radius-notice']};${type(14, 21, 600, token.text)}">${escapeHtml(value)}</td></tr>`,
  );
}

/** The width of the card, 44px tall: 12px above and below a 20px line. */
function button({ label, url }: { label: string; url: string }) {
  // Outlook ignores the padding of a link, so the cell repeats it for it.
  return table(
    'width="100%" style="width:100%;margin:24px 0 0"',
    `<tr><td align="center" bgcolor="${token.primary}" style="background-color:${token.primary};border-radius:${token['radius-control']};mso-padding-alt:12px 20px"><a href="${escapeHtml(url)}" style="display:block;padding:12px 20px;text-align:center;text-decoration:none;${type(14, 20, 600, token['on-primary'])}">${escapeHtml(label)}</a></td></tr>`,
  );
}

/** The link in plain sight, for when the button does not open, under a line. */
function fallback(url: string) {
  const safeUrl = escapeHtml(url);
  return table(
    'width="100%" style="width:100%;margin:24px 0 0"',
    `<tr><td align="center" style="padding:24px 0 0;text-align:center;border-top:1px solid ${token.border}">` +
      paragraph(CAPTION, '0 0 4px', FALLBACK) +
      // Only the link may break anywhere: words of the sentence must not.
      `<p style="margin:0;word-break:break-all;${CAPTION}"><a href="${safeUrl}" style="color:${token.primary}">${safeUrl}</a></p>` +
      '</td></tr>',
  );
}

function htmlOf(content: EmailContent, now: Date) {
  const { subject, origin, heading, notice, body, action, note, footer } =
    content;
  const card = [
    `<h1 style="margin:0 0 12px;${type(18, 26, 700, token.text)}">${escapeHtml(heading)}</h1>`,
    notice ? noticeBox(notice) : '',
    paragraph(BODY, '0', body),
    action ? button(action) : '',
    note ? paragraph(CAPTION, '12px 0 0', note) : '',
    action ? fallback(action.url) : '',
  ].join('');
  // The thick top border is the accent bar: a cell of its own would need a
  // font size outside the type rows to stay 3px tall in every client.
  const column = table(
    'width="600" style="width:100%;max-width:600px"',
    `<tr><td align="center" style="padding:0 0 24px">${header(origin)}</td></tr>` +
      `<tr><td align="center" bgcolor="${token.surface}" style="padding:32px;text-align:center;word-break:break-word;background-color:${token.surface};border:1px solid ${token.border};border-top:3px solid ${token.primary};border-radius:${token['radius-card']}">${card}</td></tr>` +
      `<tr><td align="center" style="padding:24px 16px 0;text-align:center;word-break:break-word">` +
      paragraph(CAPTION, '0 0 8px', footer) +
      paragraph(CAPTION, '0', `© ${yearOf(now)} FinTrack`) +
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
function textOf({ heading, notice, body, action, note, footer }: EmailContent) {
  return [
    heading,
    notice,
    body,
    action && `${action.label}:\n${action.url}`,
    note,
    footer,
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
