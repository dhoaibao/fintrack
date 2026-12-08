import { renderEmail, vietnamTime } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
  origin: string,
  now: Date = new Date(),
): EmailMessage {
  return renderEmail(
    {
      to,
      origin,
      label: 'Bảo mật tài khoản',
      subject: 'Đặt lại mật khẩu FinTrack',
      heading: 'Đặt lại mật khẩu',
      body: 'Chúng tôi nhận được yêu cầu đặt mật khẩu mới cho tài khoản FinTrack của bạn. Nhấn nút bên dưới để tiếp tục.',
      rows: [
        { label: 'Tài khoản', value: to },
        { label: 'Thời gian yêu cầu', value: vietnamTime(now) },
        { label: 'Hiệu lực', value: '30 phút, chỉ dùng được một lần' },
      ],
      action: { label: 'Đặt mật khẩu mới', url: resetUrl },
      footer:
        'Bạn nhận được email này vì có yêu cầu đặt lại mật khẩu cho tài khoản FinTrack dùng địa chỉ này. Nếu không phải bạn, hãy bỏ qua email; mật khẩu hiện tại vẫn giữ nguyên.',
    },
    now,
  );
}
