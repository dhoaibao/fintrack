/** The email of each notification (ADR-038, ADR-070, ADR-081, ADR-090). */
import {
  budgetPeriod,
  formatVnd,
  monthOf,
  type DebtKind,
  type Language,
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

/** The month of `YYYY-MM-DD` as "12/2026". */
function monthText(day: string): string {
  const [year, month] = day.split('-');
  return `${month}/${year}`;
}

const money = (amount: bigint) => `${formatVnd(amount)} ₫`;

/** Whole days from one `YYYY-MM-DD` to another. */
function daysBetween(from: string, to: string): number {
  const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
  return Math.round((time(to) - time(from)) / 86_400_000);
}

interface NotificationWords {
  daysLeft: (days: number) => string;
  dueToday: string;
  daysOverdue: (days: number) => string;
  /** The names of the debt form (`KIND_LABELS` in `apps/web/src/debts`). */
  kinds: Record<DebtKind, string>;
  jarTitle: (name: string, percent: number) => string;
  jarHeading: (name: string, percent: number) => string;
  jarLabel: string;
  spentInMonth: string;
  spentInDates: string;
  limitCaption: (limit: string) => string;
  limitBadge: (percent: number) => string;
  jar: string;
  month: string;
  dates: string;
  limit: string;
  spent: string;
  over: string;
  remaining: string;
  jarBody: string;
  jarBodyAlone: string;
  jarButton: string;
  jarSetting: string;
  dueTitle: (name: string, day: string) => string;
  dueLabel: string;
  minimum: string;
  amountDue: string;
  dueCaption: (date: string) => string;
  debt: string;
  kind: string;
  dueDate: string;
  toPay: string;
  payInFull: (amount: string) => string;
  payByDue: (amount: string) => string;
  payMinimum: (amount: string) => string;
  dueBody: (ask: string) => string;
  dueBodyAlone: (ask: string) => string;
  dueButton: string;
  dueSetting: string;
  manage: string;
  footer: (setting: string) => string;
}

const WORDS: Record<Language, NotificationWords> = {
  vi: {
    daysLeft: (days) => `Còn ${days} ngày`,
    dueToday: 'Hạn hôm nay',
    daysOverdue: (days) => `Quá hạn ${days} ngày`,
    kinds: {
      credit_card: 'Thẻ tín dụng',
      installment: 'Vay trả góp',
      personal: 'Vay cá nhân',
      pay_later: 'Trả sau',
    },
    jarTitle: (name, percent) => `Lọ ${name} đã dùng ${percent}%`,
    jarHeading: (name, percent) => `Lọ ${name} đã dùng ${percent}% hạn mức`,
    jarLabel: 'Cảnh báo ngân sách',
    spentInMonth: 'Đã chi trong tháng',
    spentInDates: 'Đã chi',
    limitCaption: (limit) => `Hạn mức ${limit}`,
    limitBadge: (percent) => `${percent}% hạn mức`,
    jar: 'Lọ',
    month: 'Tháng',
    dates: 'Thời gian',
    limit: 'Hạn mức',
    spent: 'Đã chi',
    over: 'Vượt',
    remaining: 'Còn lại',
    jarBody: 'Xem chi tiết ở trang Ngân sách.',
    jarBodyAlone: 'Mở trang Ngân sách của FinTrack để xem chi tiết.',
    jarButton: 'Xem ngân sách',
    jarSetting: 'Lọ dùng quá 85%',
    dueTitle: (name, day) => `${name} đến hạn ${day}`,
    dueLabel: 'Nhắc hạn trả nợ',
    minimum: 'Trả tối thiểu',
    amountDue: 'Số tiền cần trả',
    dueCaption: (date) => `Hạn trả ${date}`,
    debt: 'Khoản nợ',
    kind: 'Loại',
    dueDate: 'Hạn trả',
    toPay: 'Cần trả',
    payInFull: (amount) => `Trả đủ ${amount} để không bị tính lãi.`,
    payByDue: (amount) => `Cần trả ${amount} trước hạn.`,
    payMinimum: (amount) => `Trả tối thiểu ${amount}.`,
    dueBody: (ask) => `${ask} Trả xong, hãy ghi nhận khoản trả ở trang Nợ.`,
    dueBodyAlone: (ask) =>
      `${ask} Trả xong, hãy ghi nhận ở trang Nợ của FinTrack.`,
    dueButton: 'Xem khoản nợ',
    dueSetting: 'Nhắc hạn trả nợ',
    manage: 'Quản lý thông báo',
    footer: (setting) =>
      `Bạn nhận được email này vì đã bật thông báo qua email cho mục “${setting}” trong FinTrack. Bạn có thể tắt ở Cài đặt › Thông báo.`,
  },
  en: {
    daysLeft: (days) => `${days} ${days === 1 ? 'day' : 'days'} left`,
    dueToday: 'Due today',
    daysOverdue: (days) => `${days} ${days === 1 ? 'day' : 'days'} overdue`,
    kinds: {
      credit_card: 'Credit card',
      installment: 'Installment loan',
      personal: 'Personal loan',
      pay_later: 'Pay later',
    },
    jarTitle: (name, percent) => `${name} jar is ${percent}% used`,
    jarHeading: (name, percent) =>
      `${name} jar has used ${percent}% of its limit`,
    jarLabel: 'Budget alert',
    spentInMonth: 'Spent in the month',
    spentInDates: 'Spent',
    limitCaption: (limit) => `Limit ${limit}`,
    limitBadge: (percent) => `${percent}% of limit`,
    jar: 'Jar',
    month: 'Month',
    dates: 'Dates',
    limit: 'Limit',
    spent: 'Spent',
    over: 'Over',
    remaining: 'Remaining',
    jarBody: 'See the details on the Budget page.',
    jarBodyAlone: 'Open the Budget page of FinTrack to see the details.',
    jarButton: 'View budget',
    jarSetting: 'Jar over 85% used',
    dueTitle: (name, day) => `${name} is due ${day}`,
    dueLabel: 'Debt due reminder',
    minimum: 'Minimum payment',
    amountDue: 'Amount due',
    dueCaption: (date) => `Due date ${date}`,
    debt: 'Debt',
    kind: 'Type',
    dueDate: 'Due date',
    toPay: 'To pay',
    payInFull: (amount) => `Pay ${amount} in full to avoid interest.`,
    payByDue: (amount) => `Pay ${amount} before the due date.`,
    payMinimum: (amount) => `Pay at least ${amount}.`,
    dueBody: (ask) =>
      `${ask} After you pay, record the payment on the Debts page.`,
    dueBodyAlone: (ask) =>
      `${ask} After you pay, record it on the Debts page of FinTrack.`,
    dueButton: 'View debt',
    dueSetting: 'Debt due reminders',
    manage: 'Manage notifications',
    footer: (setting) =>
      `You received this email because you turned on email notifications for “${setting}” in FinTrack. You can turn them off in Settings › Notifications.`,
  },
};

/** How the due date stands on the day the email is sent, in Vietnam. */
function dueBadge(
  dueOn: string,
  now: Date,
  words: NotificationWords,
): EmailAmount['badge'] {
  const days = daysBetween(vietnamDay(now), dueOn);
  if (days > 0) return { text: words.daysLeft(days), tone: 'warning' };
  if (days === 0) return { text: words.dueToday, tone: 'warning' };
  return { text: words.daysOverdue(-days), tone: 'danger' };
}

/** The web page of the settings that send these emails. */
const SETTINGS_PATH = '/settings/notifications';

type Parts = Pick<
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

function partsOf(
  payload: NotificationPayload,
  now: Date,
  words: NotificationWords,
): Parts {
  if (payload.type === 'jar_alert') {
    const { spent, limit, bucketName, percent } = payload;
    const tone = spent >= limit ? 'danger' : 'warning';
    const { periodStart, periodEnd } = payload;
    const month = budgetPeriod(monthOf(periodStart));
    // An alert from before ADR-105 may name a period that is no month.
    const isMonth = month.start === periodStart && month.end === periodEnd;
    return {
      title: words.jarTitle(bucketName, percent),
      label: words.jarLabel,
      amount: {
        label: isMonth ? words.spentInMonth : words.spentInDates,
        value: formatVnd(spent),
        caption: words.limitCaption(money(limit)),
        badge: { text: words.limitBadge(percent), tone },
      },
      meter: { percent, tone },
      heading: words.jarHeading(bucketName, percent),
      rows: [
        { label: words.jar, value: bucketName },
        isMonth
          ? { label: words.month, value: monthText(periodStart) }
          : {
              label: words.dates,
              value: `${dateText(periodStart)} – ${dateText(periodEnd)}`,
            },
        { label: words.limit, value: money(limit) },
        { label: words.spent, value: money(spent) },
      ],
      total:
        spent > limit
          ? { label: words.over, value: money(spent - limit) }
          : { label: words.remaining, value: money(limit - spent) },
      body: words.jarBody,
      bodyAlone: words.jarBodyAlone,
      button: words.jarButton,
      path: '/budget',
      setting: words.jarSetting,
    };
  }
  const title = words.dueTitle(payload.debtName, dayText(payload.dueOn));
  // A loan names its minimum; a card or a Trả sau what clears the bill.
  const minimum = payload.kind === 'installment' || payload.kind === 'personal';
  const amount = money(payload.amount);
  const ask =
    payload.kind === 'credit_card'
      ? words.payInFull(amount)
      : payload.kind === 'pay_later'
        ? words.payByDue(amount)
        : words.payMinimum(amount);
  return {
    title,
    label: words.dueLabel,
    amount: {
      label: minimum ? words.minimum : words.amountDue,
      value: formatVnd(payload.amount),
      caption: words.dueCaption(dateText(payload.dueOn)),
      badge: dueBadge(payload.dueOn, now, words),
    },
    heading: title,
    rows: [
      { label: words.debt, value: payload.debtName },
      { label: words.kind, value: words.kinds[payload.kind] },
      { label: words.dueDate, value: dateText(payload.dueOn) },
    ],
    total: {
      label: minimum ? words.minimum : words.toPay,
      value: amount,
    },
    body: words.dueBody(ask),
    bodyAlone: words.dueBodyAlone(ask),
    button: words.dueButton,
    path: `/debts/${payload.debtId}`,
    setting: words.dueSetting,
  };
}

/** With no origin the email has no link, and says where to look in words. */
export function buildNotificationEmail(
  to: string,
  payload: NotificationPayload,
  origin: string | null,
  now: Date = new Date(),
  language: Language = 'vi',
): EmailMessage {
  const words = WORDS[language];
  const { title, body, bodyAlone, button, path, setting, ...shown } = partsOf(
    payload,
    now,
    words,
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
              label: words.manage,
              url: `${origin}${SETTINGS_PATH}`,
            },
          }),
      footer: words.footer(setting),
    },
    now,
    language,
  );
}
