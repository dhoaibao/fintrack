/**
 * The workspace each user chose on this device (ADR-082). Storage may be
 * blocked or hold anything, so the choice is only a hint: a workspace that the
 * user's list lacks is never shown.
 *
 * A choice made in this tab is also kept in memory, which wins over storage, so
 * that blocked storage still switches. Other tabs follow only after a reload.
 */

interface WorkspaceLike {
  id: string;
  personal?: boolean;
}

export function workspaceChoiceKey(userId: string): string {
  return `fintrack:workspace:${userId}`;
}

const chosenInTab = new Map<string, string>();
const listeners = new Set<() => void>();
let switchCount = 0;

export function readWorkspaceChoice(userId: string): string | null {
  const inTab = chosenInTab.get(userId);
  if (inTab !== undefined) return inTab;
  try {
    const stored = window.localStorage.getItem(workspaceChoiceKey(userId));
    return typeof stored === 'string' && stored.length > 0 ? stored : null;
  } catch {
    return null;
  }
}

/**
 * The chosen workspace when the list has it, else the personal one, else the
 * first: lists from before the `personal` field have the personal one first.
 */
export function pickWorkspace<T extends WorkspaceLike>(
  workspaces: readonly T[],
  choice: string | null,
): T | null {
  return (
    (choice !== null
      ? workspaces.find((workspace) => workspace.id === choice)
      : undefined) ??
    workspaces.find((workspace) => workspace.personal === true) ??
    workspaces[0] ??
    null
  );
}

/**
 * Keeps the choice and counts a switch. The shell remounts on the count, not
 * on the id, so the first load of the list never closes what is open.
 */
export function chooseWorkspace(userId: string, workspaceId: string): void {
  chosenInTab.set(userId, workspaceId);
  try {
    window.localStorage.setItem(workspaceChoiceKey(userId), workspaceId);
  } catch {
    // The choice then lasts until the page is left.
  }
  switchCount += 1;
  for (const listener of listeners) listener();
}

export function subscribeWorkspaceChoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getWorkspaceSwitchCount(): number {
  return switchCount;
}

/** For tests: forget what this tab chose. */
export function resetWorkspaceChoiceForTests(): void {
  chosenInTab.clear();
  switchCount = 0;
}
