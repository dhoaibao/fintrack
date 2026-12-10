export interface AuthClientError {
  code?: string;
  message?: string;
  status?: number;
}

const CODE_MESSAGES: Record<string, string> = {
  EMAIL_NOT_VERIFIED:
    'Email chưa được xác thực. Vui lòng kiểm tra hộp thư hoặc gửi lại liên kết xác thực.',
  INVALID_EMAIL_OR_PASSWORD: 'Email hoặc mật khẩu không đúng.',
  BANNED_USER:
    'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
  PASSWORD_TOO_SHORT: 'Mật khẩu cần ít nhất 8 ký tự.',
  PASSWORD_TOO_LONG: 'Mật khẩu tối đa 128 ký tự.',
  USER_ALREADY_EXISTS: 'Email này đã được đăng ký.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Email này đã được đăng ký.',
  INVALID_TOKEN: 'Liên kết xác thực không hợp lệ hoặc đã hết hạn.',
  TOKEN_EXPIRED: 'Liên kết xác thực đã hết hạn. Vui lòng yêu cầu email mới.',
  TOO_MANY_REQUESTS:
    'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
};

export function mapAuthErrorMessage(
  error: AuthClientError | null | undefined,
): string {
  if (!error) {
    return 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';
  }
  if (error.status === 429) {
    return CODE_MESSAGES.TOO_MANY_REQUESTS!;
  }
  if (error.code && error.code in CODE_MESSAGES) {
    return CODE_MESSAGES[error.code]!;
  }
  return 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';
}

export function getVerifyEmailCallbackUrl(): string {
  return `${window.location.origin}/verify-email`;
}

/** For a reset link that was used, has expired, or never existed. */
export const RESET_LINK_ERROR =
  'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';

export function getResetPasswordCallbackUrl(): string {
  return `${window.location.origin}/reset-password`;
}
