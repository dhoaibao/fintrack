/**
 * What each user chose to see on S01, kept in the browser for each workspace
 * (ADR-039). Storage may be blocked or hold anything, so the screen never
 * depends on it.
 */
import { useCallback, useState } from 'react';

/** The blocks that can be switched off. The hero and month cards always show. */
export const OVERVIEW_BLOCKS = [
  'jars',
  'transactions',
  'categories',
  'suggestion',
  'goals',
  'upcoming',
] as const;
export type OverviewBlock = (typeof OVERVIEW_BLOCKS)[number];

/** Enough for years of suggestions; the oldest key goes first. */
export const MAX_DISMISSED = 100;

export interface OverviewLayout {
  hidden: readonly OverviewBlock[];
  /** The keys of the suggestions set aside with "Để sau". */
  dismissed: readonly string[];
}

const DEFAULT_LAYOUT: OverviewLayout = { hidden: [], dismissed: [] };

export function layoutStorageKey(userId: string, workspaceId: string): string {
  return `fintrack:overview:${userId}:${workspaceId}`;
}

function isBlock(value: unknown): value is OverviewBlock {
  return (OVERVIEW_BLOCKS as readonly unknown[]).includes(value);
}

export function readLayout(key: string): OverviewLayout {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(key) ?? 'null',
    );
    if (typeof stored !== 'object' || stored === null) return DEFAULT_LAYOUT;
    const { hidden, dismissed } = stored as Record<string, unknown>;
    return {
      hidden: Array.isArray(hidden) ? hidden.filter(isBlock) : [],
      dismissed: Array.isArray(dismissed)
        ? dismissed
            .filter((each): each is string => typeof each === 'string')
            .slice(-MAX_DISMISSED)
        : [],
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function writeLayout(key: string, layout: OverviewLayout): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(layout));
  } catch {
    // The choice then lasts until the page is left.
  }
}

export function useOverviewLayout(
  userId: string | null,
  workspaceId: string | null,
) {
  const key =
    userId && workspaceId ? layoutStorageKey(userId, workspaceId) : null;
  const [state, setState] = useState(() => ({
    key,
    layout: key ? readLayout(key) : DEFAULT_LAYOUT,
  }));

  // Another user or workspace has a layout of its own: read it before painting.
  let current = state;
  if (state.key !== key) {
    current = { key, layout: key ? readLayout(key) : DEFAULT_LAYOUT };
    setState(current);
  }

  const change = useCallback(
    (next: (layout: OverviewLayout) => OverviewLayout) => {
      if (!key) return;
      // Read again, so that a choice made in another tab is not written over.
      setState((previous) => {
        const stored = readLayout(key);
        const base =
          stored === DEFAULT_LAYOUT && previous.key === key
            ? previous.layout
            : stored;
        const layout = next(base);
        writeLayout(key, layout);
        return { key, layout };
      });
    },
    [key],
  );

  const setShown = useCallback(
    (block: OverviewBlock, shown: boolean) =>
      change((layout) => {
        const others = layout.hidden.filter((each) => each !== block);
        return { ...layout, hidden: shown ? others : [...others, block] };
      }),
    [change],
  );

  const dismiss = useCallback(
    (suggestionKey: string) =>
      change((layout) => ({
        ...layout,
        dismissed: [
          ...layout.dismissed.filter((each) => each !== suggestionKey),
          suggestionKey,
        ].slice(-MAX_DISMISSED),
      })),
    [change],
  );

  const showAll = useCallback(
    () => change((layout) => ({ ...layout, hidden: [] })),
    [change],
  );

  const { hidden, dismissed } = current.layout;
  return {
    isShown: (block: OverviewBlock) => !hidden.includes(block),
    dismissed,
    setShown,
    showAll,
    dismiss,
  };
}
