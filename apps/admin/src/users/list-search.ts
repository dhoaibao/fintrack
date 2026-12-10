import { adminUserFilterSchema, type AdminUserFilter } from '@fintrack/shared';

/** What the address of the list holds. */
export interface ListSearch {
  q?: string;
  filter?: Exclude<AdminUserFilter, 'all'>;
}

export function validateListSearch(
  search: Record<string, unknown>,
): ListSearch {
  // The router reads a value such as 123 as a number.
  const q =
    typeof search.q === 'string' || typeof search.q === 'number'
      ? String(search.q)
      : '';
  const filter = adminUserFilterSchema.safeParse(search.filter);
  return {
    q: q || undefined,
    filter: filter.success && filter.data !== 'all' ? filter.data : undefined,
  };
}
