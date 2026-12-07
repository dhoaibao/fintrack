/** Every Vietnamese string of the notifications (ADR-038). */
import type { NotificationPayload, NotificationType } from '@fintrack/shared';
import { money } from '../goals/copy.js';

export const NOTIFICATION_COPY = {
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
} as const;

export const SETTINGS_COPY = {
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
} as const;

export const TYPE_COPY: Record<
  NotificationType,
  { title: string; description: string }
> = {
  jar_alert: {
    title: 'Lọ dùng quá 85%',
    description:
      'Báo một lần mỗi kỳ khi một lọ có nhịp chi đã dùng quá 85% hạn mức.',
  },
  debt_due: {
    title: 'Nhắc hạn trả nợ',
    description: 'Nhắc trước 3 ngày khi một khoản nợ đến hạn mà chưa trả.',
  },
};

/** `YYYY-MM-DD` as "05/12". */
function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

export function rowWords(payload: NotificationPayload): {
  title: string;
  text: string;
} {
  if (payload.type === 'jar_alert') {
    return {
      title: `Lọ ${payload.bucketName} đã dùng ${payload.percent}%`,
      text: `Đã chi ${money(payload.spent)} / ${money(payload.limit)} trong kỳ ${dayText(payload.periodStart)}–${dayText(payload.periodEnd)}.`,
    };
  }
  return {
    title: `${payload.debtName} đến hạn ${dayText(payload.dueOn)}`,
    text:
      payload.kind === 'credit_card'
        ? `Trả đủ ${money(payload.amount)} để không bị tính lãi.`
        : payload.kind === 'pay_later'
          ? `Cần trả ${money(payload.amount)} trước hạn.`
          : `Trả tối thiểu ${money(payload.amount)}.`,
  };
}

/**
 * When it was made, on the workspace's clock: "05/12 · 08:00", and "Hôm nay"
 * for the day it is now.
 */
export function whenText(day: string, time: string, today: string): string {
  const name = day === today ? NOTIFICATION_COPY.today : dayText(day);
  return `${name} · ${time}`;
}
