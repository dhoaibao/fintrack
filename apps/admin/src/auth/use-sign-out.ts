import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { authClient } from '../lib/auth-client.js';

export function useSignOut() {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      setSigningOut(false);
      await navigate({ to: '/sign-in', replace: true });
    }
  }

  return { signingOut, signOut };
}
