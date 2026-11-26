import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

// C-Controls.dc.html:84.
export function FieldError({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <span
      id={id}
      role="alert"
      className="flex items-center gap-1.5 text-small font-semibold text-danger-fg"
    >
      <CircleAlert
        aria-hidden="true"
        // 15px: C-Controls.dc.html:84.
        className="size-[15px] flex-none"
        strokeWidth={2.2}
      />
      {children}
    </span>
  );
}
