import type { EmailMessage } from './email-sender.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildVerificationEmail(
  to: string,
  verificationUrl: string,
): EmailMessage {
  const safeUrl = escapeHtml(verificationUrl);
  return {
    to,
    subject: 'Xác thực email tài khoản FinTrack',
    text: [
      'Xin chào,',
      '',
      'Vui lòng mở liên kết sau để xác thực địa chỉ email tài khoản FinTrack của bạn:',
      verificationUrl,
      '',
      'Nếu bạn không tạo tài khoản này, vui lòng bỏ qua email.',
    ].join('\n'),
    html: [
      '<p>Xin chào,</p>',
      '<p>Vui lòng nhấn vào liên kết bên dưới để xác thực địa chỉ email tài khoản FinTrack của bạn:</p>',
      `<p><a href="${safeUrl}">Xác thực email</a></p>`,
      '<p>Nếu bạn không tạo tài khoản này, vui lòng bỏ qua email.</p>',
    ].join(''),
  };
}
