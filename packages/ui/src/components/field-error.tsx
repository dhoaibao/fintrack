import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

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
      className="flex items-center gap-1.5 text-caption font-medium text-danger"
    >
      <CircleAlert
        aria-hidden="true"
        className="size-[13px] flex-none"
        strokeWidth={2.2}
      />
      {children}
    </span>
  );
}
