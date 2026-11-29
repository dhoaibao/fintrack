/**
 * The ids with `active` moved to where `over` is, or null when that changes
 * nothing, also for an id that is not in the list.
 */
export function moveId(
  ids: readonly string[],
  active: string,
  over: string | null,
): string[] | null {
  const from = ids.indexOf(active);
  const to = over === null ? -1 : ids.indexOf(over);
  if (from === -1 || to === -1 || from === to) return null;
  const next = ids.filter((id) => id !== active);
  next.splice(to, 0, active);
  return next;
}

/**
 * The items in the order of `ids`. Items that `ids` does not name come last, so
 * that a list read in between loses none.
 */
export function inOrder<T extends { id: string }>(
  items: readonly T[],
  ids: readonly string[],
): T[] {
  const place = (id: string) => {
    const index = ids.indexOf(id);
    return index === -1 ? ids.length : index;
  };
  return [...items].sort((a, b) => place(a.id) - place(b.id));
}
