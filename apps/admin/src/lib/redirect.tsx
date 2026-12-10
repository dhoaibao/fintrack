import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';

export function Redirect({ to }: { to: '/' | '/sign-in' }) {
  const navigate = useNavigate();

  useEffect(() => {
    void navigate({ to, replace: true });
  }, [navigate, to]);

  return null;
}
