import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

// C-Controls.dc.html:84.
export function FieldError({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const redesign = useRedesign();

  return (
    <span
      id={id}
      role="alert"
      className={cn(
        'flex items-center gap-1.5',
        redesign
          ? 'text-caption font-medium text-danger'
          : 'text-small font-semibold text-danger-fg',
      )}
    >
      <CircleAlert
        aria-hidden="true"
        // 15px: C-Controls.dc.html:84; 13px in the redesign.
        className={redesign ? 'size-[13px] flex-none' : 'size-[15px] flex-none'}
        strokeWidth={2.2}
      />
      {children}
    </span>
  );
}
