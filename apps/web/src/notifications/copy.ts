/** Every string of the notifications (ADR-038). */
import type {
  Language,
  NotificationPayload,
  NotificationType,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { money } from '../goals/copy.js';

export const NOTIFICATION_COPY = defineCopy(
  {
    title: 'Thông báo',
    description: 'Cảnh báo ngân sách và nhắc hạn trả nợ',
    bell: (unread: number) =>
      unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo',
    empty: 'Không có thông báo',
    emptyLine: 'Cảnh báo ngân sách và nhắc hạn trả nợ sẽ hiện ở đây.',
    filters: 'Lọc thông báo',
    all: 'Tất cả',
    today: 'Hôm nay',
    loading: 'Đang tải thông báo',
    loadError: 'Không tải được thông báo.',
    retry: 'Thử lại',
    unread: 'Chưa đọc',
    settings: 'Cài đặt thông báo',
  },
  {
    title: 'Notifications',
    description: 'Budget alerts and debt due reminders',
    bell: (unread: number) =>
      unread > 0 ? `Notifications, ${unread} unread` : 'Notifications',
    empty: 'No notifications',
    emptyLine: 'Budget alerts and debt due reminders appear here.',
    filters: 'Filter notifications',
    all: 'All',
    today: 'Today',
    loading: 'Loading notifications',
    loadError: "Couldn't load notifications.",
    retry: 'Try again',
    unread: 'Unread',
    settings: 'Notification settings',
  },
);

export const SETTINGS_COPY = defineCopy(
  {
    title: 'Thông báo',
    settings: 'Cài đặt',
    intro: 'Chọn điều FinTrack báo cho bạn trong ứng dụng và qua email.',
    inApp: 'Trong ứng dụng',
    email: 'Email',
    loading: 'Đang tải cài đặt thông báo',
    loadError: 'Không tải được cài đặt thông báo.',
    retry: 'Thử lại',
    unverifiedTitle: 'Email chưa được xác thực',
    unverified: (email: string) =>
      `FinTrack chưa gửi email được tới ${email}. Xác thực để bật thông báo qua email.`,
    needsVerified: 'Cần xác thực email',
    resend: 'Gửi lại email xác thực',
    resent: 'Đã gửi lại email xác thực',
    resentLine: 'Vui lòng kiểm tra hộp thư đến và thư rác.',
    saveError: 'Không lưu được cài đặt. Vui lòng thử lại.',
    close: 'Đã hiểu',
    back: 'Quay lại',
    switchLabel: (type: string, channel: string) => `${type}: ${channel}`,
  },
  {
    title: 'Notifications',
    settings: 'Settings',
    intro: 'Choose what FinTrack tells you in the app and by email.',
    inApp: 'In the app',
    email: 'Email',
    loading: 'Loading notification settings',
    loadError: "Couldn't load the notification settings.",
    retry: 'Try again',
    unverifiedTitle: 'Email not verified',
    unverified: (email: string) =>
      `FinTrack can't send email to ${email} yet. Verify it to turn on email notifications.`,
    needsVerified: 'Email verification needed',
    resend: 'Resend verification email',
    resent: 'Verification email sent again',
    resentLine: 'Please check your inbox and spam folder.',
    saveError: "Couldn't save the settings. Please try again.",
    close: 'Got it',
    back: 'Back',
    switchLabel: (type: string, channel: string) => `${type}: ${channel}`,
  },
);

export const TYPE_COPY = defineCopy<
  Record<NotificationType, { title: string; description: string }>
>(
  {
    jar_alert: {
      title: 'Lọ dùng quá 85%',
      description:
        'Báo một lần mỗi kỳ khi một lọ có nhịp chi đã dùng quá 85% hạn mức.',
    },
    debt_due: {
      title: 'Nhắc hạn trả nợ',
      description: 'Nhắc trước 3 ngày khi một khoản nợ đến hạn mà chưa trả.',
    },
  },
  {
    jar_alert: {
      title: 'Jar over 85% used',
      description:
        'Alerts once per period when a jar with a spending pace has used more than 85% of its limit.',
    },
    debt_due: {
      title: 'Debt due reminders',
      description: 'Reminds you 3 days before an unpaid debt is due.',
    },
  },
);

const ROW_COPY = defineCopy(
  {
    jarTitle: (name: string, percent: number) =>
      `Lọ ${name} đã dùng ${percent}%`,
    jarText: (spent: string, limit: string, from: string, to: string) =>
      `Đã chi ${spent} / ${limit} trong kỳ ${from}–${to}.`,
    dueTitle: (name: string, day: string) => `${name} đến hạn ${day}`,
    payInFull: (amount: string) => `Trả đủ ${amount} để không bị tính lãi.`,
    payByDue: (amount: string) => `Cần trả ${amount} trước hạn.`,
    payMinimum: (amount: string) => `Trả tối thiểu ${amount}.`,
  },
  {
    jarTitle: (name: string, percent: number) =>
      `${name} jar is ${percent}% used`,
    jarText: (spent: string, limit: string, from: string, to: string) =>
      `Spent ${spent} / ${limit} in the period ${from}–${to}.`,
    dueTitle: (name: string, day: string) => `${name} is due ${day}`,
    payInFull: (amount: string) => `Pay ${amount} in full to avoid interest.`,
    payByDue: (amount: string) => `Pay ${amount} before the due date.`,
    payMinimum: (amount: string) => `Pay at least ${amount}.`,
  },
);

/** `YYYY-MM-DD` as "05/12". */
function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

export function rowWords(
  payload: NotificationPayload,
  language: Language = 'vi',
): {
  title: string;
  text: string;
} {
  const words = ROW_COPY[language];
  if (payload.type === 'jar_alert') {
    return {
      title: words.jarTitle(payload.bucketName, payload.percent),
      text: words.jarText(
        money(payload.spent),
        money(payload.limit),
        dayText(payload.periodStart),
        dayText(payload.periodEnd),
      ),
    };
  }
  const amount = money(payload.amount);
  return {
    title: words.dueTitle(payload.debtName, dayText(payload.dueOn)),
    text:
      payload.kind === 'credit_card'
        ? words.payInFull(amount)
        : payload.kind === 'pay_later'
          ? words.payByDue(amount)
          : words.payMinimum(amount),
  };
}

/**
 * When it was made, on the workspace's clock: "05/12 · 08:00", and "Hôm nay"
 * for the day it is now.
 */
export function whenText(
  day: string,
  time: string,
  today: string,
  language: Language = 'vi',
): string {
  const name = day === today ? NOTIFICATION_COPY[language].today : dayText(day);
  return `${name} · ${time}`;
}
