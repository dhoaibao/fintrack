import type { Language } from '@fintrack/shared';
import { renderEmail, vietnamTime } from './email-layout.js';
import type { EmailMessage } from './email-sender.js';

interface VerificationWords {
  label: string;
  subject: string;
  heading: string;
  body: string;
  account: string;
  requestedAt: string;
  button: string;
  footer: string;
}

const WORDS: Record<Language, VerificationWords> = {
  vi: {
    label: 'Xác thực tài khoản',
    subject: 'Xác thực email tài khoản FinTrack',
    heading: 'Xác thực địa chỉ email',
    body: 'Cảm ơn bạn đã đăng ký FinTrack. Nhấn nút bên dưới để xác thực địa chỉ email và bắt đầu dùng tài khoản.',
    account: 'Tài khoản',
    requestedAt: 'Thời gian yêu cầu',
    button: 'Xác thực email',
    footer:
      'Bạn nhận được email này vì địa chỉ này vừa được dùng để đăng ký tài khoản FinTrack. Nếu không phải bạn, hãy bỏ qua email này.',
  },
  en: {
    label: 'Account verification',
    subject: 'Verify the email of your FinTrack account',
    heading: 'Verify your email address',
    body: 'Thank you for signing up for FinTrack. Press the button below to verify your email address and start using your account.',
    account: 'Account',
    requestedAt: 'Requested at',
    button: 'Verify email',
    footer:
      'You received this email because this address was just used to sign up for a FinTrack account. If that was not you, ignore this email.',
  },
};

export function buildVerificationEmail(
  to: string,
  verificationUrl: string,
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
      ],
      action: { label: words.button, url: verificationUrl },
      footer: words.footer,
    },
    now,
    language,
  );
}
