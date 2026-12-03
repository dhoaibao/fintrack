import type { EmailMessage } from './email-sender.js';
import { escapeHtml } from './escape-html.js';

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
): EmailMessage {
  const safeUrl = escapeHtml(resetUrl);
  return {
    to,
    subject: 'Đặt lại mật khẩu FinTrack',
    text: [
      'Xin chào,',
      '',
      'Vui lòng mở liên kết sau để đặt mật khẩu mới cho tài khoản FinTrack của bạn:',
      resetUrl,
      '',
      'Liên kết có hiệu lực trong 30 phút và chỉ dùng được một lần.',
      'Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email. Mật khẩu hiện tại vẫn giữ nguyên.',
    ].join('\n'),
    html: [
      '<p>Xin chào,</p>',
      '<p>Vui lòng nhấn vào liên kết bên dưới để đặt mật khẩu mới cho tài khoản FinTrack của bạn:</p>',
      `<p><a href="${safeUrl}">Đặt mật khẩu mới</a></p>`,
      '<p>Liên kết có hiệu lực trong 30 phút và chỉ dùng được một lần.</p>',
      '<p>Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email. Mật khẩu hiện tại vẫn giữ nguyên.</p>',
    ].join(''),
  };
}
