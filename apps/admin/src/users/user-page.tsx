import { Button, Card, Skeleton } from '@fintrack/ui';
import type { AdminSignInMethod, AdminUser } from '@fintrack/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearch } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { fetchUser, type UserAction } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import { LoadError } from '../shell/load-error.js';
import { ActionDialog } from './action-dialog.js';
import { ACTIONS, actionsFor, refusalOf } from './actions.js';
import { formatDate } from './format.js';
import type { ListSearch } from './list-search.js';
import { StatusBadge } from './user-badges.js';

const METHODS: Record<AdminSignInMethod, string> = {
  password: 'Mật khẩu',
  google: 'Google',
};

/** A value the account does not have. */
const NONE = '—';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="text-body [overflow-wrap:anywhere] text-text">
        {children}
      </dd>
    </div>
  );
}

function Fields({ user }: { user: AdminUser }) {
  return (
    <Card>
      <dl className="grid gap-4 md:grid-cols-2">
        <Field label="Tên">{user.name}</Field>
        <Field label="Email">{user.email}</Field>
        <Field label="Đăng nhập bằng">
          {user.signInMethods.map((method) => METHODS[method]).join(', ') ||
            NONE}
        </Field>
        <Field label="Ngày tạo">{formatDate(user.createdAt)}</Field>
        <Field label="Hoạt động gần nhất">
          {user.lastActiveAt ? formatDate(user.lastActiveAt) : NONE}
        </Field>
        <Field label="Số không gian">{user.workspaceCount}</Field>
        <Field label="Vai trò">
          {user.role === 'admin' ? 'Quản trị viên' : 'Người dùng'}
        </Field>
        <Field label="Trạng thái">
          <StatusBadge user={user} />
        </Field>
        {user.disabled ? (
          <Field label="Lý do vô hiệu hóa">{user.disableReason ?? NONE}</Field>
        ) : null}
      </dl>
    </Card>
  );
}

function Actions({ user }: { user: AdminUser }) {
  const { data: session } = authClient.useSession();
  const [open, setOpen] = useState<UserAction | null>(null);
  const ownId = session?.user.id ?? '';

  return (
    <Card className="flex flex-col gap-3 md:flex-row md:items-start">
      {actionsFor(user).map((action) => {
        const refusal = refusalOf(action, user, ownId);
        return (
          <div key={action} className="flex flex-col gap-1.5 md:max-w-60">
            <Button
              variant="secondary"
              disabled={refusal !== null}
              aria-describedby={refusal ? `${action}-refusal` : undefined}
              onClick={() => setOpen(action)}
              className="w-full max-md:h-11 md:self-start"
            >
              {ACTIONS[action].label}
            </Button>
            {refusal ? (
              <p
                id={`${action}-refusal`}
                className="text-caption text-text-muted"
              >
                {refusal}
              </p>
            ) : null}
          </div>
        );
      })}
      {open ? (
        <ActionDialog
          action={open}
          userId={user.id}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Card>
  );
}

function Placeholder() {
  return (
    <Card
      role="status"
      aria-label="Đang tải…"
      className="grid gap-4 md:grid-cols-2"
    >
      {[0, 1, 2, 3, 4, 5].map((field) => (
        <div key={field} className="flex flex-col gap-2">
          <Skeleton className="h-3 w-24 rounded-badge" />
          <Skeleton className="h-4 w-48 max-w-full rounded-badge" />
        </div>
      ))}
    </Card>
  );
}

export function UserPage() {
  const { userId = '' } = useParams({ strict: false });
  const search: ListSearch = useSearch({ strict: false });
  const user = useQuery({
    queryKey: ['user', userId],
    queryFn: ({ signal }) => fetchUser(userId, { signal }),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-start gap-1">
        <Link
          to="/"
          search={search}
          className="inline-flex min-h-11 items-center gap-1 rounded-badge pr-1.5 text-small font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-halo-button"
        >
          <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2} />
          Người dùng
        </Link>
        <h1 className="text-h1 text-text">Thông tin người dùng</h1>
      </div>
      {user.data ? (
        <>
          <Fields user={user.data} />
          <Actions user={user.data} />
        </>
      ) : user.isPending ? (
        <Placeholder />
      ) : (
        <LoadError onRetry={() => void user.refetch()} />
      )}
    </div>
  );
}
