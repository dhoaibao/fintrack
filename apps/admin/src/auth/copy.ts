/** The text of the screens before and around a session (ADR-090). */
import { defineCopy } from '@fintrack/ui';

export const AUTH_COPY = defineCopy(
  {
    appName: 'FinTrack Quản trị',
    language: 'Ngôn ngữ',
    loadingSession: 'Đang tải phiên đăng nhập',
    title: 'Đăng nhập quản trị',
    email: 'Email',
    password: 'Mật khẩu',
    emailMissing: 'Vui lòng nhập email.',
    passwordMissing: 'Vui lòng nhập mật khẩu.',
    signIn: 'Đăng nhập',
    note: 'Trang quản trị chỉ hỗ trợ đăng nhập bằng email và mật khẩu. Nếu bạn chỉ dùng Google, hãy đặt mật khẩu qua mục "Quên mật khẩu" trong ứng dụng FinTrack.',
    notAdmin: 'Tài khoản này không có quyền quản trị.',
    signOut: 'Đăng xuất',
    errors: {
      // The words of apps/web/src/auth, for the same codes.
      fallback: 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.',
      tooMany: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
      codes: {
        EMAIL_NOT_VERIFIED:
          'Email chưa được xác thực. Vui lòng kiểm tra hộp thư hoặc gửi lại liên kết xác thực.',
        INVALID_EMAIL_OR_PASSWORD: 'Email hoặc mật khẩu không đúng.',
        BANNED_USER:
          'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
      },
    },
  },
  {
    appName: 'FinTrack Admin',
    language: 'Language',
    loadingSession: 'Loading your session',
    title: 'Admin sign in',
    email: 'Email',
    password: 'Password',
    emailMissing: 'Please enter your email.',
    passwordMissing: 'Please enter your password.',
    signIn: 'Sign in',
    note: 'The admin site signs in with email and password only. If you only use Google, set a password through "Forgot password?" in the FinTrack app.',
    notAdmin: 'This account has no admin access.',
    signOut: 'Sign out',
    errors: {
      fallback: 'Could not complete the request right now. Please try again.',
      tooMany: 'You are going too fast. Please wait a moment and try again.',
      codes: {
        EMAIL_NOT_VERIFIED:
          'Your email is not verified. Check your inbox or resend the verification link.',
        INVALID_EMAIL_OR_PASSWORD: 'Wrong email or password.',
        BANNED_USER:
          'Your account has been disabled. Please contact the administrator.',
      },
    },
  },
);
