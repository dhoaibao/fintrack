import { Button, useCopy } from '@fintrack/ui';
import { AuthColumn } from './auth-column.js';
import { AUTH_COPY } from './copy.js';
import { useSignOut } from './use-sign-out.js';

export function NotAdmin() {
  const { signingOut, signOut } = useSignOut();
  const copy = useCopy(AUTH_COPY);

  return (
    <AuthColumn>
      <h1 className="text-body text-text">{copy.notAdmin}</h1>
      <Button
        variant="secondary"
        size="lg"
        loading={signingOut}
        onClick={() => void signOut()}
        className="w-full"
      >
        {copy.signOut}
      </Button>
    </AuthColumn>
  );
}
