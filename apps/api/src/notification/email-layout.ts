/**
 * The one look of every email (ADR-070): the name, a card, and why the email
 * arrived. Mail clients are the reason for tables, inline styles, and no images.
 */
import type { EmailMessage } from './email-sender.js';
import { EMAIL_TOKENS as token } from './email-theme.js';
import { escapeHtml } from './escape-html.js';

export interface EmailContent {
  to: string;
  subject: string;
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

const HEADER = table(
  '',
  '<tr>' +
    `<td aria-hidden="true" width="32" height="32" align="center" bgcolor="${token.primary}" style="width:32px;height:32px;background-color:${token.primary};border-radius:${token['radius-control']};${type(16, 23, 700, token['on-primary'])}">F</td>` +
    `<td style="padding-left:12px;letter-spacing:-0.02em;${type(16, 23, 700, token.text)}">FinTrack</td>` +
    '</tr>',
);

function noticeBox(value: string) {
  return table(
    'width="100%" style="width:100%;margin:0 0 16px"',
    `<tr><td bgcolor="${token['warning-soft']}" style="padding:12px 16px;background-color:${token['warning-soft']};border:1px solid ${token['warning-border']};border-radius:${token['radius-notice']};${type(14, 21, 600, token.text)}">${escapeHtml(value)}</td></tr>`,
  );
}

function button({ label, url }: { label: string; url: string }) {
  // Outlook ignores the padding of a link, so the cell repeats it for it.
  return table(
    'style="margin:20px 0 0"',
    `<tr><td bgcolor="${token.primary}" style="background-color:${token.primary};border-radius:${token['radius-control']};mso-padding-alt:12px 20px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;text-decoration:none;${type(14, 20, 600, token['on-primary'])}">${escapeHtml(label)}</a></td></tr>`,
  );
}

/** The link in plain sight, for when the button does not open. */
function fallback(url: string) {
  const safeUrl = escapeHtml(url);
  return (
    paragraph(CAPTION, '20px 0 4px', FALLBACK) +
    `<p style="margin:0;word-break:break-all;${CAPTION}"><a href="${safeUrl}" style="color:${token.primary}">${safeUrl}</a></p>`
  );
}

function htmlOf(content: EmailContent) {
  const { subject, heading, notice, body, action, note, footer } = content;
  const card = [
    `<h1 style="margin:0 0 12px;${type(18, 26, 700, token.text)}">${escapeHtml(heading)}</h1>`,
    notice ? noticeBox(notice) : '',
    paragraph(BODY, '0', body),
    action ? button(action) : '',
    note ? paragraph(BODY, '16px 0 0', note) : '',
    action ? fallback(action.url) : '',
  ].join('');
  const column = table(
    'width="600" style="width:100%;max-width:600px"',
    `<tr><td style="padding:0 0 16px">${HEADER}</td></tr>` +
      `<tr><td bgcolor="${token.surface}" style="padding:20px;word-break:break-word;background-color:${token.surface};border:1px solid ${token.border};border-radius:${token['radius-card']}">${card}</td></tr>` +
      `<tr><td style="padding:16px 0 0;word-break:break-word;${CAPTION}">${escapeHtml(footer)}</td></tr>`,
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

export function renderEmail(content: EmailContent): EmailMessage {
  return {
    to: content.to,
    subject: content.subject,
    text: textOf(content),
    html: htmlOf(content),
  };
}
