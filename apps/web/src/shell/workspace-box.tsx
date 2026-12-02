import { useActiveWorkspace } from '../lib/workspace.js';

/**
 * Which workspace is shown. It has no chevron and opens nothing while switching
 * is not built (ADR-047).
 */
export function WorkspaceBox() {
  const { workspace } = useActiveWorkspace();
  if (!workspace) return null;
  const initial = Array.from(workspace.name.trim())[0]?.toUpperCase() ?? '';

  return (
    <div className="mt-1 mb-0.5 flex flex-none items-center gap-2.5 rounded-icon border border-border bg-surface-2 px-2.5 py-2">
      <span
        aria-hidden="true"
        className="flex size-6 flex-none items-center justify-center rounded-segment bg-primary-soft-strong text-caption leading-[14px] font-bold text-primary dark:text-primary-hover"
      >
        {initial}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-overline font-medium tracking-normal text-text-muted">
          Không gian
        </span>
        <span className="truncate text-small font-semibold text-text">
          {workspace.name}
        </span>
      </span>
    </div>
  );
}
