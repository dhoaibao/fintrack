import { renderEmail } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

export function buildVerificationEmail(
  to: string,
  verificationUrl: string,
  origin: string,
): EmailMessage {
  return renderEmail({
    to,
    origin,
    label: 'Xác thực tài khoản',
    subject: 'Xác thực email tài khoản FinTrack',
    heading: 'Xác thực địa chỉ email',
    body: 'Cảm ơn bạn đã đăng ký FinTrack. Nhấn nút bên dưới để xác thực địa chỉ email và bắt đầu dùng tài khoản.',
    action: { label: 'Xác thực email', url: verificationUrl },
    footer:
      'Bạn nhận được email này vì địa chỉ này vừa được dùng để đăng ký tài khoản FinTrack. Nếu không phải bạn, hãy bỏ qua email này.',
  });
}
