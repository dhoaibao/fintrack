import { renderEmail } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
  origin: string,
): EmailMessage {
  return renderEmail({
    to,
    origin,
    label: 'Bảo mật tài khoản',
    subject: 'Đặt lại mật khẩu FinTrack',
    heading: 'Đặt lại mật khẩu',
    body: 'Chúng tôi nhận được yêu cầu đặt mật khẩu mới cho tài khoản FinTrack của bạn. Nhấn nút bên dưới để tiếp tục.',
    action: { label: 'Đặt mật khẩu mới', url: resetUrl },
    note: 'Liên kết có hiệu lực trong 30 phút và chỉ dùng được một lần.',
    footer:
      'Bạn nhận được email này vì có yêu cầu đặt lại mật khẩu cho tài khoản FinTrack dùng địa chỉ này. Nếu không phải bạn, hãy bỏ qua email; mật khẩu hiện tại vẫn giữ nguyên.',
  });
}
