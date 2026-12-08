/** The email of each notification, in Vietnamese (ADR-038, ADR-070, ADR-081). */
import {
  formatVnd,
  type DebtKind,
  type NotificationPayload,
} from '@fintrack/shared';
import {
  renderEmail,
  vietnamDay,
  type EmailAmount,
  type EmailContent,
} from './email-layout.js';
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

/** Whole days from one `YYYY-MM-DD` to another. */
function daysBetween(from: string, to: string): number {
  const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
  return Math.round((time(to) - time(from)) / 86_400_000);
}

/** How the due date stands on the day the email is sent, in Vietnam. */
function dueBadge(dueOn: string, now: Date): EmailAmount['badge'] {
  const days = daysBetween(vietnamDay(now), dueOn);
  if (days > 0) return { text: `Còn ${days} ngày`, tone: 'warning' };
  if (days === 0) return { text: 'Hạn hôm nay', tone: 'warning' };
  return { text: `Quá hạn ${-days} ngày`, tone: 'danger' };
}

/** The names of the debt form (`KIND_LABELS` in `apps/web/src/debts`). */
const KIND_NAMES: Record<DebtKind, string> = {
  credit_card: 'Thẻ tín dụng',
  installment: 'Vay trả góp',
  personal: 'Vay cá nhân',
  pay_later: 'Trả sau',
};

/** The web page of the settings that send these emails. */
const SETTINGS_PATH = '/settings/notifications';

type Words = Pick<
  EmailContent,
  'label' | 'amount' | 'meter' | 'heading' | 'rows' | 'total'
> & {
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

function wordsOf(payload: NotificationPayload, now: Date): Words {
  if (payload.type === 'jar_alert') {
    const { spent, limit } = payload;
    const title = `Lọ ${payload.bucketName} đã dùng ${payload.percent}%`;
    const tone = spent >= limit ? 'danger' : 'warning';
    return {
      title,
      label: 'Cảnh báo ngân sách',
      amount: {
        label: 'Đã chi trong kỳ',
        value: formatVnd(spent),
        caption: `Hạn mức ${money(limit)}`,
        badge: { text: `${payload.percent}% hạn mức`, tone },
      },
      meter: { percent: payload.percent, tone },
      heading: `${title} hạn mức`,
      rows: [
        { label: 'Lọ', value: payload.bucketName },
        {
          label: 'Kỳ',
          value: `${dateText(payload.periodStart)} – ${dateText(payload.periodEnd)}`,
        },
        { label: 'Hạn mức', value: money(limit) },
        { label: 'Đã chi', value: money(spent) },
      ],
      total:
        spent > limit
          ? { label: 'Vượt', value: money(spent - limit) }
          : { label: 'Còn lại', value: money(limit - spent) },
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
    amount: {
      label: minimum ? 'Trả tối thiểu' : 'Số tiền cần trả',
      value: formatVnd(payload.amount),
      caption: `Hạn trả ${dateText(payload.dueOn)}`,
      badge: dueBadge(payload.dueOn, now),
    },
    heading: title,
    rows: [
      { label: 'Khoản nợ', value: payload.debtName },
      { label: 'Loại', value: KIND_NAMES[payload.kind] },
      { label: 'Hạn trả', value: dateText(payload.dueOn) },
    ],
    total: {
      label: minimum ? 'Trả tối thiểu' : 'Cần trả',
      value: money(payload.amount),
    },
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
  now: Date = new Date(),
): EmailMessage {
  const { title, body, bodyAlone, button, path, setting, ...shown } = wordsOf(
    payload,
    now,
  );
  return renderEmail(
    {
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
    },
    now,
  );
}
