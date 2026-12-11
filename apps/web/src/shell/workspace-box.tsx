import { MAX_OWNED_WORKSPACES } from '@fintrack/shared';
import { Menu, cn, useCopy, type MenuItem } from '@fintrack/ui';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useActiveWorkspace } from '../lib/workspace.js';
import { SHELL_COPY } from './copy.js';
import { useOpenWorkspaceCreate } from './workspace-create.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '';
}

function Tile({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-6 flex-none items-center justify-center rounded-segment bg-primary-soft-strong text-caption leading-[14px] font-bold text-primary dark:text-primary-hover"
    >
      {initialOf(name)}
    </span>
  );
}

/**
 * The user's workspaces, the current one checked, then the new one (ADR-082).
 * Empty until the list is read.
 */
export function useWorkspaceMenuItems(): MenuItem[] {
  const { workspaces, workspaceId, ownedCount, switchTo } =
    useActiveWorkspace();
  const openCreate = useOpenWorkspaceCreate();
  const copy = useCopy(SHELL_COPY).workspace;
  if (workspaces.length === 0) return [];

  const full = ownedCount >= MAX_OWNED_WORKSPACES;
  const items: MenuItem[] = workspaces.map((workspace) => {
    const current = workspace.id === workspaceId;
    return {
      key: `workspace:${workspace.id}`,
      // The check alone does not reach a screen reader.
      label: current ? copy.inUse(workspace.name) : workspace.name,
      icon: current ? <Check /> : <span className="size-4" />,
      onSelect: () => switchTo(workspace.id),
    };
  });
  if (openCreate) {
    items.push({
      key: 'workspace:create',
      label: full ? copy.full : copy.create,
      icon: <Plus />,
      disabled: full,
      separatorBefore: true,
      onSelect: openCreate,
    });
  }
  return items;
}

/** Which workspace is shown; it opens the switcher (ADR-047, ADR-082). */
export function WorkspaceBox() {
  const { workspace } = useActiveWorkspace();
  const items = useWorkspaceMenuItems();
  const copy = useCopy(SHELL_COPY).workspace;
  if (!workspace) return null;

  return (
    <Menu
      label={copy.menu}
      align="start"
      items={items}
      trigger={
        <button
          type="button"
          aria-label={`${copy.label}: ${workspace.name}. ${copy.menu}`}
          className={cn(
            'mt-1 mb-0.5 flex w-full flex-none cursor-pointer items-center gap-2.5 rounded-icon border border-border bg-surface-2 px-2.5 py-2 text-left hover:bg-surface-3',
            FOCUS,
          )}
        >
          <Tile name={workspace.name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-overline font-medium tracking-normal text-text-muted">
              {copy.label}
            </span>
            <span className="truncate text-small font-semibold text-text">
              {workspace.name}
            </span>
          </span>
          <ChevronsUpDown
            aria-hidden="true"
            className="size-4 flex-none text-text-muted"
            strokeWidth={2}
          />
        </button>
      }
    />
  );
}
