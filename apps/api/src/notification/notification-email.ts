/** The email of each notification, in Vietnamese (ADR-038, ADR-070, ADR-080). */
import {
  formatVnd,
  type DebtKind,
  type NotificationPayload,
} from '@fintrack/shared';
import { renderEmail, type EmailContent } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

/** `YYYY-MM-DD` as "05/12". */
function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

/** `YYYY-MM-DD` as "05/12/2026". */
function dateText(day: string): string {
  const [year] = day.split('-');
  return `${dayText(day)}/${year}`;
}

const money = (amount: bigint) => `${formatVnd(amount)} ₫`;

/** The names of the debt form (`KIND_LABELS` in `apps/web/src/debts`). */
const KIND_NAMES: Record<DebtKind, string> = {
  credit_card: 'Thẻ tín dụng',
  installment: 'Vay trả góp',
  personal: 'Vay cá nhân',
  pay_later: 'Trả sau',
};

/** The web page of the settings that send these emails. */
const SETTINGS_PATH = '/settings/notifications';

type Words = Pick<EmailContent, 'label' | 'heading' | 'meter' | 'rows'> & {
  title: string;
  /** What to do, above the button. */
  body: string;
  /** What to do where the email has no button. */
  bodyAlone: string;
  button: string;
  /** The page of the web app that the button opens. */
  path: string;
  /** The name of the setting that sends this email. */
  setting: string;
};

function wordsOf(payload: NotificationPayload): Words {
  if (payload.type === 'jar_alert') {
    const { spent, limit } = payload;
    const title = `Lọ ${payload.bucketName} đã dùng ${payload.percent}%`;
    return {
      title,
      label: 'Ngân sách',
      heading: `${title} hạn mức`,
      meter: {
        percent: payload.percent,
        tone: spent >= limit ? 'danger' : 'warning',
      },
      rows: [
        { label: 'Đã chi', value: money(spent), strong: true },
        { label: 'Hạn mức', value: money(limit) },
        spent > limit
          ? { label: 'Vượt', value: money(spent - limit) }
          : { label: 'Còn lại', value: money(limit - spent) },
        {
          label: 'Kỳ',
          value: `${dayText(payload.periodStart)}–${dayText(payload.periodEnd)}`,
        },
      ],
      body: 'Xem chi tiết ở trang Ngân sách.',
      bodyAlone: 'Mở trang Ngân sách của FinTrack để xem chi tiết.',
      button: 'Xem ngân sách',
      path: '/budget',
      setting: 'Lọ dùng quá 85%',
    };
  }
  const title = `${payload.debtName} đến hạn ${dayText(payload.dueOn)}`;
  // A loan names its minimum; a card or a Trả sau what clears the bill.
  const minimum = payload.kind === 'installment' || payload.kind === 'personal';
  const ask =
    payload.kind === 'credit_card'
      ? `Trả đủ ${money(payload.amount)} để không bị tính lãi.`
      : payload.kind === 'pay_later'
        ? `Cần trả ${money(payload.amount)} trước hạn.`
        : `Trả tối thiểu ${money(payload.amount)}.`;
  return {
    title,
    label: 'Nhắc hạn trả nợ',
    heading: title,
    rows: [
      {
        label: 'Khoản nợ',
        value: `${payload.debtName} · ${KIND_NAMES[payload.kind]}`,
      },
      { label: 'Hạn trả', value: dateText(payload.dueOn) },
      {
        label: minimum ? 'Trả tối thiểu' : 'Cần trả',
        value: money(payload.amount),
        strong: true,
      },
    ],
    body: `${ask} Trả xong, hãy ghi nhận khoản trả ở trang Nợ.`,
    bodyAlone: `${ask} Trả xong, hãy ghi nhận ở trang Nợ của FinTrack.`,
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
  const { title, body, bodyAlone, button, path, setting, ...shown } =
    wordsOf(payload);
  return renderEmail({
    to,
    // A name typed by a user must not break the subject line.
    subject: `FinTrack: ${title.replace(/\s+/g, ' ')}`,
    origin,
    ...shown,
    body: origin === null ? bodyAlone : body,
    ...(origin === null
      ? {}
      : {
          action: { label: button, url: `${origin}${path}` },
          manage: {
            label: 'Quản lý thông báo',
            url: `${origin}${SETTINGS_PATH}`,
          },
        }),
    footer: `Bạn nhận được email này vì đã bật thông báo qua email cho mục “${setting}” trong FinTrack. Bạn có thể tắt ở Cài đặt › Thông báo.`,
  });
}
