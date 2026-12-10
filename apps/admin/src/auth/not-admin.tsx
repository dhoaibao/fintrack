import { Button } from '@fintrack/ui';
import { AuthColumn } from './auth-column.js';
import { useSignOut } from './use-sign-out.js';

export function NotAdmin() {
  const { signingOut, signOut } = useSignOut();

  return (
    <AuthColumn>
      <h1 className="text-body text-text">
        Tài khoản này không có quyền quản trị.
      </h1>
      <Button
        variant="secondary"
        size="lg"
        loading={signingOut}
        onClick={() => void signOut()}
        className="w-full"
      >
        Đăng xuất
      </Button>
    </AuthColumn>
  );
}
