// The sign-in part of apps/web/src/auth/auth-errors.ts, with the same words.
export interface AuthClientError {
  code?: string;
  message?: string;
  status?: number;
}

const FALLBACK = 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';
const TOO_MANY_REQUESTS =
  'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.';

const CODE_MESSAGES: Record<string, string> = {
  EMAIL_NOT_VERIFIED:
    'Email chưa được xác thực. Vui lòng kiểm tra hộp thư hoặc gửi lại liên kết xác thực.',
  INVALID_EMAIL_OR_PASSWORD: 'Email hoặc mật khẩu không đúng.',
  BANNED_USER:
    'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
  TOO_MANY_REQUESTS,
};

export function mapAuthErrorMessage(
  error: AuthClientError | null | undefined,
): string {
  if (error?.status === 429) return TOO_MANY_REQUESTS;
  return (error?.code && CODE_MESSAGES[error.code]) || FALLBACK;
}
