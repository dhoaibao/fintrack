import type { Language } from '@fintrack/shared';
import { renderEmail, vietnamTime } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

interface PasswordResetWords {
  label: string;
  subject: string;
  heading: string;
  body: string;
  account: string;
  requestedAt: string;
  validity: string;
  lifetime: string;
  button: string;
  footer: string;
}

const WORDS: Record<Language, PasswordResetWords> = {
  vi: {
    label: 'Bảo mật tài khoản',
    subject: 'Đặt lại mật khẩu FinTrack',
    heading: 'Đặt lại mật khẩu',
    body: 'Chúng tôi nhận được yêu cầu đặt mật khẩu mới cho tài khoản FinTrack của bạn. Nhấn nút bên dưới để tiếp tục.',
    account: 'Tài khoản',
    requestedAt: 'Thời gian yêu cầu',
    validity: 'Hiệu lực',
    lifetime: '30 phút, chỉ dùng được một lần',
    button: 'Đặt mật khẩu mới',
    footer:
      'Bạn nhận được email này vì có yêu cầu đặt lại mật khẩu cho tài khoản FinTrack dùng địa chỉ này. Nếu không phải bạn, hãy bỏ qua email; mật khẩu hiện tại vẫn giữ nguyên.',
  },
  en: {
    label: 'Account security',
    subject: 'Reset your FinTrack password',
    heading: 'Reset your password',
    body: 'We received a request to set a new password for your FinTrack account. Press the button below to continue.',
    account: 'Account',
    requestedAt: 'Requested at',
    validity: 'Valid for',
    lifetime: '30 minutes, can be used only once',
    button: 'Set a new password',
    footer:
      'You received this email because a password reset was requested for the FinTrack account with this address. If that was not you, ignore this email; your current password stays the same.',
  },
};

export function buildPasswordResetEmail(
  to: string,
  resetUrl: string,
  origin: string,
  now: Date = new Date(),
  language: Language = 'vi',
): EmailMessage {
  const words = WORDS[language];
  return renderEmail(
    {
      to,
      origin,
      label: words.label,
      subject: words.subject,
      heading: words.heading,
      body: words.body,
      rows: [
        { label: words.account, value: to },
        { label: words.requestedAt, value: vietnamTime(now) },
        { label: words.validity, value: words.lifetime },
      ],
      action: { label: words.button, url: resetUrl },
      footer: words.footer,
    },
    now,
    language,
  );
}
