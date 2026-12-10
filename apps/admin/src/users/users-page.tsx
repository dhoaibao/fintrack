import { Button, Card, Chip, cn, EmptyState, Skeleton } from '@fintrack/ui';
import type { AdminUser, AdminUserFilter } from '@fintrack/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchUsers } from '../lib/api.js';
import { LoadError } from '../shell/load-error.js';
import { formatDate } from './format.js';
import type { ListSearch } from './list-search.js';
import { RoleBadge, StatusBadge } from './user-badges.js';

const FILTERS: readonly { value: AdminUserFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'admin', label: 'Quản trị viên' },
  { value: 'disabled', label: 'Đã vô hiệu hóa' },
  { value: 'unverified', label: 'Chưa xác thực' },
];

const SEARCH_LABEL = 'Tìm theo tên hoặc email';
const SEARCH_DELAY_MS = 300;

// From 1024px the heads and every row share these columns.
const COLUMNS =
  'lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_11rem_6rem] lg:items-center lg:gap-4';

/** The value once it has stood still, so that typing sends one request. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function UserRow({ user, search }: { user: AdminUser; search: ListSearch }) {
  return (
    <li>
      <Link
        to="/users/$userId"
        params={{ userId: user.id }}
        search={search}
        className={cn(
          'flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button',
          COLUMNS,
        )}
      >
        <span className="flex min-w-0 basis-full flex-col">
          <span className="truncate text-body font-semibold text-text">
            {user.name}
          </span>
          <span className="truncate text-caption text-text-muted">
            {user.email}
          </span>
        </span>
        <span className="empty:hidden lg:empty:block">
          {user.role === 'admin' ? <RoleBadge /> : null}
        </span>
        <span>
          <StatusBadge user={user} />
        </span>
        <span className="ml-auto text-caption text-text-muted tabular-nums lg:ml-0">
          {formatDate(user.createdAt)}
        </span>
      </Link>
    </li>
  );
}

function Placeholder() {
  return (
    <Card
      padding="none"
      role="status"
      aria-label="Đang tải…"
      className="divide-y divide-border"
    >
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="flex min-h-16 flex-col justify-center gap-2 px-5"
        >
          <Skeleton className="h-3.5 w-40 rounded-badge" />
          <Skeleton className="h-3 w-56 max-w-full rounded-badge" />
        </div>
      ))}
    </Card>
  );
}

function UserList({
  query,
  filter,
  search,
}: {
  query: string;
  filter: AdminUserFilter;
  search: ListSearch;
}) {
  const list = useInfiniteQuery({
    queryKey: ['users', filter, query],
    queryFn: ({ pageParam, signal }) =>
      fetchUsers({ query, filter, cursor: pageParam }, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

  if (list.isPending) return <Placeholder />;
  if (!list.data) return <LoadError onRetry={() => void list.refetch()} />;

  const users = list.data.pages.flatMap((page) => page.users);
  if (users.length === 0) {
    return (
      <EmptyState
        tone="neutral"
        icon={Search}
        title="Không tìm thấy người dùng nào."
        description={null}
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <Card padding="none" className="w-full overflow-hidden">
        <div
          aria-hidden="true"
          className={cn(
            'hidden border-b border-border px-5 py-3 text-overline text-text-muted uppercase',
            COLUMNS,
          )}
        >
          <span>Tên</span>
          <span>Vai trò</span>
          <span>Trạng thái</span>
          <span>Ngày tạo</span>
        </div>
        <ul className="divide-y divide-border">
          {users.map((user) => (
            <UserRow key={user.id} user={user} search={search} />
          ))}
        </ul>
      </Card>
      {list.isFetchNextPageError ? (
        <LoadError onRetry={() => void list.fetchNextPage()} />
      ) : list.hasNextPage ? (
        <Button
          variant="secondary"
          loading={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
          className="max-md:h-11"
        >
          Xem thêm
        </Button>
      ) : null}
    </div>
  );
}

export function UsersPage() {
  const search: ListSearch = useSearch({ strict: false });
  const navigate = useNavigate();
  const [text, setText] = useState(search.q ?? '');
  const query = useSettled(text.trim());
  const filter = search.filter ?? 'all';
  // What the address keeps, and what the way back from a user restores.
  const kept: ListSearch = {
    q: text.trim() || undefined,
    filter: search.filter,
  };

  useEffect(() => {
    if ((search.q ?? '') === query) return;
    void navigate({
      to: '/',
      search: { q: query || undefined, filter: search.filter },
      replace: true,
    });
  }, [navigate, query, search.q, search.filter]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-h1 text-text">Người dùng</h1>
      <div className="relative w-full max-w-90">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          strokeWidth={2}
        />
        <input
          type="search"
          aria-label={SEARCH_LABEL}
          placeholder={SEARCH_LABEL}
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-10 w-full rounded-control border border-border bg-surface pr-3 pl-9 text-body text-text caret-primary outline-hidden placeholder:text-text-muted focus:border-primary focus:shadow-halo-field max-md:h-11 [&::-webkit-search-cancel-button]:appearance-none"
        />
      </div>
      <div className="flex flex-wrap gap-2 max-md:gap-y-4">
        {FILTERS.map(({ value, label }) => (
          <Chip
            key={value}
            selected={filter === value}
            onClick={() =>
              void navigate({
                to: '/',
                search: {
                  q: text.trim() || undefined,
                  filter: value === 'all' ? undefined : value,
                },
                replace: true,
              })
            }
          >
            {label}
          </Chip>
        ))}
      </div>
      <UserList query={query} filter={filter} search={kept} />
    </div>
  );
}
