/** The email of each notification, in Vietnamese (ADR-038, ADR-070). */
import { formatVnd, type NotificationPayload } from '@fintrack/shared';
import { renderEmail } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

/** `YYYY-MM-DD` as "05/12". */
function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

const money = (amount: bigint) => `${formatVnd(amount)} ₫`;

interface Words {
  title: string;
  heading: string;
  notice: string;
  /** What to do, above the button. */
  body: string;
  /** What to do where the email has no button. */
  bodyAlone: string;
  button: string;
  /** The page of the web app that the button opens. */
  path: string;
  /** The name of the setting that sends this email. */
  setting: string;
}

function wordsOf(payload: NotificationPayload): Words {
  if (payload.type === 'jar_alert') {
    const title = `Lọ ${payload.bucketName} đã dùng ${payload.percent}%`;
    return {
      title,
      heading: `${title} hạn mức`,
      notice: `Đã chi ${money(payload.spent)} / ${money(payload.limit)} trong kỳ ${dayText(payload.periodStart)}–${dayText(payload.periodEnd)}.`,
      body: 'Xem chi tiết ở trang Ngân sách.',
      bodyAlone: 'Mở trang Ngân sách của FinTrack để xem chi tiết.',
      button: 'Xem ngân sách',
      path: '/budget',
      setting: 'Lọ dùng quá 85%',
    };
  }
  const title = `${payload.debtName} đến hạn ${dayText(payload.dueOn)}`;
  return {
    title,
    heading: title,
    notice:
      payload.kind === 'credit_card'
        ? `Trả đủ ${money(payload.amount)} để không bị tính lãi.`
        : payload.kind === 'pay_later'
          ? `Cần trả ${money(payload.amount)} trước hạn.`
          : `Trả tối thiểu ${money(payload.amount)}.`,
    body: 'Trả xong, hãy ghi nhận khoản trả ở trang Nợ.',
    bodyAlone: 'Trả xong, hãy ghi nhận ở trang Nợ của FinTrack.',
    button: 'Xem khoản nợ',
    path: `/debts/${payload.debtId}`,
    setting: 'Nhắc hạn trả nợ',
  };
}

/** With no origin the email has no link, and says where to look in words. */
export function buildNotificationEmail(
  to: string,
  payload: NotificationPayload,
  origin: string | null,
): EmailMessage {
  const words = wordsOf(payload);
  return renderEmail({
    to,
    // A name typed by a user must not break the subject line.
    subject: `FinTrack: ${words.title.replace(/\s+/g, ' ')}`,
    origin,
    heading: words.heading,
    notice: words.notice,
    body: origin === null ? words.bodyAlone : words.body,
    ...(origin === null
      ? {}
      : { action: { label: words.button, url: `${origin}${words.path}` } }),
    footer: `Bạn nhận được email này vì đã bật thông báo qua email cho mục “${words.setting}” trong FinTrack. Bạn có thể tắt ở Cài đặt › Thông báo.`,
  });
}
