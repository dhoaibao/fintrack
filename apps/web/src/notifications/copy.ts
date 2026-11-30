/** Every Vietnamese string of the notifications (ADR-038). */
import type { NotificationPayload, NotificationType } from '@fintrack/shared';
import { money } from '../goals/copy.js';

export const NOTIFICATION_COPY = {
  title: 'Thông báo',
  description: 'Cảnh báo hũ ngân sách và nhắc hạn trả nợ',
  bell: (unread: number) =>
    unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo',
  empty: 'Chưa có thông báo nào.',
  loading: 'Đang tải thông báo',
  loadError: 'Không tải được thông báo.',
  retry: 'Thử lại',
  unread: 'Chưa đọc',
  settings: 'Cài đặt thông báo',
} as const;

export const SETTINGS_COPY = {
  title: 'Thông báo',
  heading: 'Cài đặt thông báo',
  intro: 'Chọn điều FinTrack báo cho bạn trong ứng dụng và qua email.',
  inApp: 'Trong ứng dụng',
  email: 'Email',
  loading: 'Đang tải cài đặt thông báo',
  loadError: 'Không tải được cài đặt thông báo.',
  retry: 'Thử lại',
  unverified:
    'Địa chỉ email chưa được xác thực nên FinTrack chưa gửi email được.',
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
        : `Trả tối thiểu ${money(payload.amount)}.`,
  };
}

/** When it was made, on the workspace's clock: "05/12 · 08:00". */
export function whenText(day: string, time: string): string {
  return `${dayText(day)} · ${time}`;
}
