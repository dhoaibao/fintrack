/** The email of each notification, in Vietnamese (ADR-038). */
import { formatVnd, type NotificationPayload } from '@fintrack/shared';
import type { EmailMessage } from './email-sender.js';
import { escapeHtml } from './escape-html.js';

/** `YYYY-MM-DD` as "05/12". */
function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

const money = (amount: bigint) => `${formatVnd(amount)} ₫`;

function wordsOf(payload: NotificationPayload): {
  subject: string;
  lines: string[];
} {
  if (payload.type === 'jar_alert') {
    const title = `Lọ ${payload.bucketName} đã dùng ${payload.percent}%`;
    return {
      subject: title,
      lines: [
        `${title} hạn mức.`,
        `Đã chi ${money(payload.spent)} / ${money(payload.limit)} trong kỳ ${dayText(payload.periodStart)}–${dayText(payload.periodEnd)}.`,
        'Mở trang Ngân sách của FinTrack để xem chi tiết.',
      ],
    };
  }
  const title = `${payload.debtName} đến hạn ${dayText(payload.dueOn)}`;
  return {
    subject: title,
    lines: [
      `${title}.`,
      payload.kind === 'credit_card'
        ? `Trả đủ ${money(payload.amount)} để không bị tính lãi.`
        : `Trả tối thiểu ${money(payload.amount)}.`,
      'Trả xong, hãy ghi nhận ở trang Nợ của FinTrack.',
    ],
  };
}

const FOOTER = 'Bạn tắt được email này ở phần Cài đặt thông báo của FinTrack.';

export function buildNotificationEmail(
  to: string,
  payload: NotificationPayload,
): EmailMessage {
  const { subject, lines } = wordsOf(payload);
  const all = ['Xin chào,', ...lines, FOOTER];
  return {
    to,
    // A name typed by a user must not break the subject line.
    subject: `FinTrack: ${subject.replace(/\s+/g, ' ')}`,
    text: all.join('\n\n'),
    html: all.map((line) => `<p>${escapeHtml(line)}</p>`).join(''),
  };
}
